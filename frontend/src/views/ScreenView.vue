<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import dayjs from 'dayjs'
import { monitorApi, pondApi } from '@/api/farm'
import { adminApi } from '@/api/admin'
import type { Alert, Pond, PondApply, PondRealtime } from '@/api/types'
import type { EChartsOption } from 'echarts'
import { clockTime, num } from '@/utils/format'
import { aggregateRegions, belongsToRegion, type RegionItem, type RegionStat } from '@/utils/screenRegions'
import { allRegionFeatures, jiangxiGeo, loadCityGeo, type GeoCollection } from '@/assets/geo'
import TechPanel from '@/components/screen/TechPanel.vue'
import ScreenMap from '@/components/screen/ScreenMap.vue'
import EChart from '@/components/base/EChart.vue'
import AppIcon from '@/components/base/AppIcon.vue'

const router = useRouter()

const ponds = ref<Pond[]>([])
const compare = ref<PondRealtime[]>([])
const alerts = ref<Alert[]>([])
const applications = ref<PondApply[]>([])
const now = ref(dayjs())
const online = ref(false)
const mapLevel = ref<'province' | 'city'>('province')
const selectedCityCode = ref<string | null>(null)
const selectedCountyCode = ref<string | null>(null)
const hover = ref<{ stat: RegionStat; x: number; y: number } | null>(null)
const trendPondId = ref<string | number>('all')

let timer: number | null = null
let clockTimer: number | null = null

const pondById = computed(() => new Map(ponds.value.map((pond) => [pond.id, pond])))
const pondAddress = (pondId: number) => pondById.value.get(pondId)?.addressRegion ?? null
const shortTime = (value: string | null) => (value ? dayjs(value).format('MM-DD HH:mm') : '—')

const approvedPonds = computed(
  () => ponds.value.filter((pond) => pond.lifecycle === 'active' || pond.lifecycle == null),
)
const pendingApplications = computed(() => applications.value.filter((a) => a.status === 'pending'))
const pendingCreates = computed(() => pendingApplications.value.filter((a) => a.applyType === 'create'))
const pendingDisposes = computed(() => pendingApplications.value.filter((a) => a.applyType === 'dispose'))
const pendingAlerts = computed(() => alerts.value.filter((a) => a.status === 'pending'))
const warningAlerts = computed(() => pendingAlerts.value)

const selectedCode = computed(() => selectedCountyCode.value ?? selectedCityCode.value)
const selectedCityName = computed(
  () => jiangxiGeo.features.find((f) => String(f.properties.adcode) === selectedCityCode.value)?.properties.name,
)
const selectedCountyName = computed(
  () => allRegionFeatures.find((f) => String(f.properties.adcode) === selectedCountyCode.value)?.properties.name,
)
const scopeLabel = computed(() => selectedCountyName.value ?? selectedCityName.value ?? '江西省')
const inScope = (address: string | null) =>
  !selectedCode.value || belongsToRegion(address, selectedCode.value, allRegionFeatures)

const scopedApprovedPonds = computed(() => approvedPonds.value.filter((pond) => inScope(pond.addressRegion)))
const scopedPendingCreates = computed(() => pendingCreates.value.filter((a) => inScope(a.addressRegion)))
const scopedPendingDisposes = computed(() => pendingDisposes.value.filter((a) => inScope(a.addressRegion)))
const scopedAlerts = computed(() => alerts.value.filter((a) => inScope(pondAddress(a.pondId))))
const scopedPendingAlerts = computed(() => scopedAlerts.value.filter((a) => a.status === 'pending'))
const scopedWarningAlerts = computed(() => scopedPendingAlerts.value)
const scopedPondIds = computed(() => new Set(scopedApprovedPonds.value.map((pond) => pond.id)))
const scopedCompare = computed(() => compare.value.filter((item) => scopedPondIds.value.has(item.pondId)))

const regionItems = computed<RegionItem[]>(() => [
  ...approvedPonds.value.map((pond) => ({ address: pond.addressRegion, approved: true })),
  ...pendingCreates.value.map((a) => ({ address: a.addressRegion, pendingCreate: true })),
  ...pendingDisposes.value.map((a) => ({ address: a.addressRegion, pendingDispose: true })),
  ...warningAlerts.value.map((a) => ({ address: pondAddress(a.pondId), warning: true })),
])

const currentGeo = ref<GeoCollection>(jiangxiGeo)
const currentMapName = ref('jiangxi')
let geoRequest = 0

watch(
  [mapLevel, selectedCityCode],
  async ([level, code]) => {
    const request = ++geoRequest
    if (level === 'city' && code) {
      const geo = await loadCityGeo(code)
      if (request !== geoRequest) return
      currentGeo.value = geo
      currentMapName.value = `city-${code}`
      return
    }
    currentGeo.value = jiangxiGeo
    currentMapName.value = 'jiangxi'
  },
  { immediate: true },
)

const mapStats = computed(() => aggregateRegions(currentGeo.value.features, regionItems.value, allRegionFeatures))

const kpis = computed(() => {
  const list = scopedCompare.value
  const avgDo = list.length ? list.reduce((acc, item) => acc + item.realtime.currentDo, 0) / list.length : 0
  const running = list.filter((item) => item.realtime.aeratorOn).length
  return {
    approved: scopedApprovedPonds.value.length,
    todo: scopedPendingCreates.value.length + scopedPendingDisposes.value.length,
    warnings: scopedWarningAlerts.value.length,
    running,
    avgDo: num(avgDo),
  }
})

const todoCards = computed(() => [
  {
    label: '鱼塘申请',
    value: scopedPendingCreates.value.length,
    unit: '条',
    mark: '申',
    tone: 'cyan',
    route: '/admin/applies',
  },
  {
    label: '异常处理',
    value: scopedPendingAlerts.value.length,
    unit: '条',
    mark: '异',
    tone: 'amber',
    route: '/admin/alerts',
  },
  {
    label: '撤销鱼塘',
    value: scopedPendingDisposes.value.length,
    unit: '条',
    mark: '撤',
    tone: 'red',
    route: '/admin/applies',
  },
])

const applyList = computed(() =>
  [...scopedPendingCreates.value, ...scopedPendingDisposes.value]
    .sort((a, b) => (a.applyTime < b.applyTime ? 1 : -1))
    .slice(0, 5),
)

const alertList = computed(() =>
  [...scopedPendingAlerts.value].sort((a, b) => (a.pondTime < b.pondTime ? 1 : -1)).slice(0, 5),
)

const ranking = computed(() => [...mapStats.value].sort((a, b) => b.approved - a.approved).slice(0, 5))
const rankingMax = computed(() => Math.max(1, ...ranking.value.map((item) => item.approved)))

const levelCounts = computed(() => {
  const counts = { urgent: 0, warn: 0, info: 0 }
  scopedPendingAlerts.value.forEach((alert) => {
    if (alert.level in counts) counts[alert.level as keyof typeof counts] += 1
  })
  return counts
})
const riskTotal = computed(() => levelCounts.value.urgent + levelCounts.value.warn + levelCounts.value.info)
const pondClock = computed(() => {
  const first = scopedCompare.value[0]?.realtime.pondTime
  return first ? clockTime(first) : '—'
})

const trendBase = computed(() => {
  if (trendPondId.value !== 'all') {
    return scopedCompare.value.find((item) => item.pondId === trendPondId.value)
  }
  return scopedCompare.value[0]
})

const trendPoints = computed(() => {
  const list = scopedCompare.value
  if (!list.length) return []

  if (trendPondId.value !== 'all') {
    return list.find((item) => item.pondId === trendPondId.value)?.realtime.history.map((p) => p.doValue) ?? []
  }

  const length = Math.max(...list.map((item) => item.realtime.history.length))
  return Array.from({ length }, (_, index) => {
    const values = list
      .map((item) => item.realtime.history[index]?.doValue)
      .filter((value): value is number => typeof value === 'number')
    return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null
  })
})

const trendName = computed(() => {
  if (trendPondId.value !== 'all') {
    return scopedCompare.value.find((item) => item.pondId === trendPondId.value)?.pondName ?? '单塘趋势'
  }
  return `全部鱼塘平均（${scopedCompare.value.length} 口）`
})

watch(scopedCompare, (list) => {
  if (trendPondId.value !== 'all' && !list.some((item) => item.pondId === trendPondId.value)) {
    trendPondId.value = 'all'
  }
})

const trendOption = computed<EChartsOption>(() => {
  const base = trendBase.value?.realtime
  return {
    animationDuration: 300,
    grid: { left: 38, right: 12, top: 18, bottom: 22 },
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(6,24,44,0.94)',
      borderColor: 'rgba(53,214,255,0.35)',
      textStyle: { color: '#d6ecff', fontSize: 11 },
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      axisLine: { lineStyle: { color: 'rgba(120,180,230,0.22)' } },
      axisTick: { show: false },
      axisLabel: { color: 'rgba(160,200,235,0.55)', fontSize: 10, hideOverlap: true },
      data: (base?.history ?? []).map((p) =>
        p.pondTime
          ? dayjs(p.pondTime).format('HH:mm')
          : dayjs(base?.pondTime)
              .subtract(base?.elapsedMinutes ?? 0, 'minute')
              .add(p.minuteOffset, 'minute')
              .format('HH:mm'),
      ),
    },
    yAxis: {
      type: 'value',
      scale: true,
      axisLabel: { color: 'rgba(160,200,235,0.55)', fontSize: 10 },
      splitLine: { lineStyle: { color: 'rgba(120,180,230,0.1)' } },
    },
    series: trendPoints.value.length
      ? [{
          name: trendName.value,
          type: 'line' as const,
          smooth: 0.3,
          showSymbol: false,
          lineStyle: { width: 1.8, color: '#35d6ff' },
          itemStyle: { color: '#35d6ff' },
          areaStyle: {
            color: {
              type: 'linear' as const,
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: 'rgba(53,214,255,0.26)' },
                { offset: 1, color: 'rgba(53,214,255,0)' },
              ],
            },
          },
          data: trendPoints.value,
        }]
      : [],
  }
})

async function load() {
  try {
    const [pondList, alertPage, applyPage] = await Promise.all([
      pondApi.list(),
      adminApi.alerts({ page: 1, size: 200 }),
      adminApi.applies({ page: 1, size: 200 }),
    ])
    ponds.value = pondList
    alerts.value = alertPage.records
    applications.value = applyPage.records
    compare.value = pondList.length
      ? await monitorApi.compare(pondList.map((pond) => pond.id), { historyLimit: 120 })
      : []
    online.value = true
  } catch {
    online.value = false
  }
}

function handleSelect(stat: RegionStat) {
  if (mapLevel.value === 'province') {
    selectedCityCode.value = stat.adcode
    selectedCountyCode.value = null
    mapLevel.value = 'city'
    return
  }
  selectedCountyCode.value = selectedCountyCode.value === stat.adcode ? null : stat.adcode
}

function goProvince() {
  mapLevel.value = 'province'
  selectedCityCode.value = null
  selectedCountyCode.value = null
}

function goCity() {
  if (!selectedCityCode.value) return
  mapLevel.value = 'city'
  selectedCountyCode.value = null
}

onMounted(() => {
  load()
  timer = window.setInterval(load, 10000)
  clockTimer = window.setInterval(() => (now.value = dayjs()), 1000)
})

onBeforeUnmount(() => {
  if (timer) window.clearInterval(timer)
  if (clockTimer) window.clearInterval(clockTimer)
})
</script>

<template>
  <div class="screen">
    <div class="screen-bg" />
    <i class="frame-corner tl" />
    <i class="frame-corner tr" />
    <i class="frame-corner bl" />
    <i class="frame-corner br" />

    <header class="screen-head">
      <nav class="head-tabs">
        <span class="tab is-active">态势总览</span>
        <span class="tab">事件处置</span>
        <span class="tab">运行监测</span>
      </nav>
      <div class="head-title">
        <span class="head-title-main">智慧鱼塘 · 江西省运营大屏</span>
        <span class="head-title-sub">AQUAGUARD · JIANGXI SMART POND OPERATION CENTER</span>
      </div>
      <div class="head-meta">
        <span class="live" :class="{ 'is-off': !online }"><i />{{ online ? '实时在线' : '连接中断' }}</span>
        <span class="clock">{{ now.format('YYYY-MM-DD HH:mm:ss') }}</span>
        <button class="ghost-btn" @click="router.push('/admin/overview')">
          <AppIcon name="logout" :size="13" />返回后台
        </button>
      </div>
    </header>

    <main class="screen-body">
      <aside class="col">
        <TechPanel title="待办总览" sub="TO-DO OVERVIEW" :badge="kpis.todo">
          <div class="todo-row">
            <button
              v-for="card in todoCards"
              :key="card.label"
              class="todo-card"
              :class="`tone-${card.tone}`"
              @click="router.push(card.route)"
            >
              <span class="todo-mark">{{ card.mark }}</span>
              <span class="todo-num">{{ card.value }}</span>
              <span class="todo-label">{{ card.label }}<em>{{ card.unit }}</em></span>
            </button>
          </div>
        </TechPanel>

        <TechPanel title="鱼塘申请" sub="APPLICATIONS" :badge="applyList.length" class="apply-panel">
          <ul class="feed">
            <li v-for="item in applyList" :key="item.id" class="feed-item">
              <span class="dot" :class="item.applyType === 'create' ? 'is-cyan' : 'is-red'" />
              <div class="feed-main">
                <p class="feed-title">{{ item.pondName || `申请 #${item.id}` }}</p>
                <p class="feed-sub">{{ item.applyTypeDesc }} · {{ item.ownerName || '—' }}</p>
              </div>
              <span class="feed-time">{{ shortTime(item.applyTime) }}</span>
            </li>
            <li v-if="!applyList.length" class="empty">
              <AppIcon name="check" :size="22" />
              <span>暂无待审申请</span>
            </li>
          </ul>
        </TechPanel>

        <TechPanel title="异常处置" sub="ALERTS" :badge="scopedPendingAlerts.length" class="grow">
          <ul class="feed">
            <li v-for="item in alertList" :key="item.id" class="feed-item">
              <span class="dot" :class="item.level === 'urgent' ? 'is-red' : 'is-amber'" />
              <div class="feed-main">
                <p class="feed-title">{{ item.message }}</p>
                <p class="feed-sub">{{ item.alertTypeDesc }} · {{ item.levelDesc }}</p>
              </div>
              <span class="feed-time">{{ shortTime(item.pondTime) }}</span>
            </li>
            <li v-if="!alertList.length" class="empty">
              <AppIcon name="check" :size="22" />
              <span>暂无待处理异常</span>
            </li>
          </ul>
        </TechPanel>
      </aside>

      <section class="col center">
        <div class="map-crumb">
          <button class="crumb" :class="{ 'is-current': mapLevel === 'province' }" @click="goProvince">江西省</button>
          <template v-if="selectedCityCode">
            <span class="crumb-sep">/</span>
            <button class="crumb" :class="{ 'is-current': !selectedCountyCode }" @click="goCity">
              {{ selectedCityName }}
            </button>
          </template>
          <template v-if="selectedCountyName">
            <span class="crumb-sep">/</span>
            <span class="crumb is-current">{{ selectedCountyName }}</span>
          </template>
          <span class="crumb-tip">{{ mapLevel === 'province' ? '点击地市下钻' : '点击区县查看明细' }}</span>
        </div>

        <div class="map-wrap">
          <div class="map-backdrop">
            <svg viewBox="0 0 800 620" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
              <defs>
                <radialGradient id="mb-core" cx="50%" cy="46%" r="52%">
                  <stop offset="0%" stop-color="#3fd6ff" stop-opacity=".20" />
                  <stop offset="60%" stop-color="#2a9fe0" stop-opacity=".07" />
                  <stop offset="100%" stop-color="#2a9fe0" stop-opacity="0" />
                </radialGradient>
                <pattern id="mb-grid" width="46" height="46" patternUnits="userSpaceOnUse">
                  <path d="M46 0H0V46" fill="none" stroke="#3aa8dd" stroke-opacity=".12" stroke-width="1" />
                </pattern>
              </defs>
              <rect width="800" height="620" fill="url(#mb-grid)" />
              <ellipse cx="400" cy="290" rx="330" ry="250" fill="url(#mb-core)" />
              <g fill="none" stroke="#4fc3f0" stroke-opacity=".16">
                <circle cx="400" cy="290" r="180" />
                <circle cx="400" cy="290" r="248" stroke-dasharray="4 10" />
                <circle cx="400" cy="290" r="306" stroke-opacity=".08" />
              </g>
              <g stroke="#4fc3f0" stroke-opacity=".22" stroke-width="1">
                <path d="M400 40v46M400 534v46M150 290h46M604 290h46" />
              </g>
              <circle cx="400" cy="290" r="3" fill="#5fe0ff" fill-opacity=".7" />
            </svg>
          </div>

          <ScreenMap
            :geo="currentGeo"
            :map-name="currentMapName"
            :stats="mapStats"
            :selected-code="selectedCode"
            @select="handleSelect"
            @hover="hover = $event"
          />

          <div class="map-sheen" />
          <div v-if="hover" class="map-tip" :style="{ left: `${hover.x + 18}px`, top: `${hover.y - 12}px` }">
            <p class="tip-name">{{ hover.stat.name }}</p>
            <p class="tip-row"><i class="k k-cyan" />已获批<b>{{ hover.stat.approved }}</b> 口</p>
            <p class="tip-row"><i class="k k-amber" />待办事件<b>{{ hover.stat.pending }}</b> 条</p>
            <p class="tip-row"><i class="k k-red" />待处理预警<b>{{ hover.stat.warnings }}</b> 条</p>
          </div>
        </div>

        <div class="map-foot">
          <div class="foot-cell">
            <span class="foot-label">已获批鱼塘</span>
            <span class="foot-value">{{ kpis.approved }}<em>口</em></span>
          </div>
          <div class="foot-cell">
            <span class="foot-label">待办事件</span>
            <span class="foot-value is-amber">{{ kpis.todo }}<em>条</em></span>
          </div>
          <div class="foot-cell">
            <span class="foot-label">待处理预警</span>
            <span class="foot-value is-red">{{ kpis.warnings }}<em>条</em></span>
          </div>
          <div class="foot-cell">
            <span class="foot-label">增氧机运行</span>
            <span class="foot-value is-green">{{ kpis.running }}<em>台</em></span>
          </div>
          <div class="foot-cell">
            <span class="foot-label">平均溶氧</span>
            <span class="foot-value">{{ kpis.avgDo }}<em>mg/L</em></span>
          </div>
        </div>
      </section>

      <aside class="col">
        <TechPanel title="风险构成" sub="RISK MIX">
          <div class="risk">
            <div class="risk-bar">
              <span class="seg is-red" :style="{ flex: levelCounts.urgent || 0.001 }" />
              <span class="seg is-amber" :style="{ flex: levelCounts.warn || 0.001 }" />
              <span class="seg is-cyan" :style="{ flex: levelCounts.info || 0.001 }" />
            </div>
            <div class="risk-legend">
              <span><i class="k k-red" />紧急 {{ levelCounts.urgent }}</span>
              <span><i class="k k-amber" />警告 {{ levelCounts.warn }}</span>
              <span><i class="k k-cyan" />提示 {{ levelCounts.info }}</span>
            </div>
            <p class="risk-note">当前范围 {{ scopeLabel }} · 待处理 {{ riskTotal }} 条预警</p>
          </div>
        </TechPanel>

        <TechPanel title="区域排行" sub="REGION RANKING" class="grow">
          <ul class="rank">
            <li v-for="(item, index) in ranking" :key="item.adcode" class="rank-item">
              <span class="rank-no" :class="{ 'is-top': index === 0 }">{{ index + 1 }}</span>
              <span class="rank-name">{{ item.name }}</span>
              <span class="rank-bar"><i :style="{ width: `${(item.approved / rankingMax) * 100}%` }" /></span>
              <span class="rank-val">{{ item.approved }}</span>
            </li>
            <li v-if="!ranking.length" class="empty">暂无数据</li>
          </ul>
        </TechPanel>

        <TechPanel title="溶氧趋势" :badge="`${scopedCompare.length}口`" class="grow">
          <template #actions>
            <select v-model="trendPondId" class="trend-select" aria-label="选择趋势鱼塘">
              <option value="all">全部鱼塘</option>
              <option v-for="pond in scopedCompare" :key="pond.pondId" :value="pond.pondId">
                {{ pond.pondName }}
              </option>
            </select>
          </template>
          <EChart :option="trendOption" height="100%" />
        </TechPanel>
      </aside>
    </main>

    <footer class="screen-foot">
      <span>数据每 10 秒刷新</span>
      <span class="foot-sep">·</span>
      <span>鱼塘时钟 {{ pondClock }}</span>
      <span class="foot-right">AquaGuard v1.0 · 智慧水利江西省重点实验室</span>
    </footer>
  </div>
</template>

<style scoped>
.screen {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100vh;
  padding: 0 16px 10px;
  color: #d6ecff;
  background: #030c1a;
  overflow: hidden;
  font-family: var(--font-sans);
}

.screen-bg {
  position: absolute;
  inset: 0;
  background:
    radial-gradient(1200px 620px at 50% 12%, rgba(20, 92, 170, 0.42), transparent 62%),
    radial-gradient(900px 520px at 50% 100%, rgba(9, 60, 110, 0.45), transparent 70%),
    linear-gradient(180deg, #061527 0%, #030b16 55%, #02070f 100%);
  pointer-events: none;
}

.screen-bg::after {
  content: '';
  position: absolute;
  inset: 0;
  background-image:
    linear-gradient(rgba(53, 214, 255, 0.05) 1px, transparent 1px),
    linear-gradient(90deg, rgba(53, 214, 255, 0.05) 1px, transparent 1px);
  background-size: 48px 48px;
  mask-image: radial-gradient(circle at 50% 45%, #000 35%, transparent 78%);
}

.frame-corner {
  position: absolute;
  width: 22px;
  height: 22px;
  border: 2px solid rgba(64, 190, 255, 0.75);
  pointer-events: none;
  z-index: 3;
}

.frame-corner.tl { top: 8px; left: 8px; border-right: 0; border-bottom: 0; }
.frame-corner.tr { top: 8px; right: 8px; border-left: 0; border-bottom: 0; }
.frame-corner.bl { bottom: 8px; left: 8px; border-right: 0; border-top: 0; }
.frame-corner.br { bottom: 8px; right: 8px; border-left: 0; border-top: 0; }

.map-sheen {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    radial-gradient(58% 42% at 46% 26%, rgba(130, 230, 255, 0.22), transparent 68%),
    linear-gradient(165deg, rgba(255, 255, 255, 0.07) 0%, transparent 38%),
    linear-gradient(180deg, rgba(4, 16, 30, 0) 58%, rgba(3, 12, 24, 0.62) 100%);
  mix-blend-mode: screen;
}

.screen-head {
  position: relative;
  z-index: 2;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  height: 76px;
  flex: none;
}

.head-tabs {
  display: flex;
  gap: 6px;
}

.tab {
  padding: 5px 14px;
  font-size: 12px;
  letter-spacing: 0.06em;
  color: rgba(160, 200, 235, 0.6);
  border: 1px solid rgba(64, 158, 255, 0.18);
  background: rgba(10, 38, 70, 0.5);
}

.tab.is-active {
  color: #06182c;
  background: linear-gradient(180deg, #8ce6ff, #2fa8ee);
  border-color: transparent;
  font-weight: 600;
}

.head-title {
  text-align: center;
}

.head-title-main {
  display: block;
  font-size: 26px;
  font-weight: 700;
  letter-spacing: 0.16em;
  color: #eaf7ff;
  text-shadow: 0 0 22px rgba(53, 168, 255, 0.75);
}

.head-title-sub {
  display: block;
  margin-top: 2px;
  font-size: 10px;
  letter-spacing: 0.3em;
  color: rgba(122, 176, 220, 0.65);
}

.head-meta {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 14px;
  font-size: 12px;
  color: rgba(170, 208, 240, 0.8);
}

.live {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border: 1px solid rgba(55, 224, 176, 0.35);
  color: #7ef0c8;
  background: rgba(12, 60, 52, 0.35);
}

.live i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #37e0b0;
  box-shadow: 0 0 8px #37e0b0;
}

.live.is-off {
  color: #ff9a90;
  border-color: rgba(255, 107, 107, 0.4);
  background: rgba(70, 20, 24, 0.35);
}

.live.is-off i {
  background: #ff6b6b;
  box-shadow: 0 0 8px #ff6b6b;
}

.clock {
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.06em;
}

.ghost-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 12px;
  font-size: 12px;
  color: rgba(170, 210, 245, 0.85);
  background: rgba(12, 44, 80, 0.6);
  border: 1px solid rgba(64, 158, 255, 0.3);
  cursor: pointer;
}

.ghost-btn:hover {
  color: #fff;
  border-color: rgba(53, 214, 255, 0.7);
}

.trend-select {
  width: 96px;
  height: 24px;
  padding: 0 4px;
  font-size: 10px;
  color: #cfeaff;
  background: rgba(10, 42, 72, 0.9);
  border: 1px solid rgba(53, 214, 255, 0.28);
  border-radius: 4px;
  outline: none;
}

.trend-select option {
  color: #d6ecff;
  background: #0a2138;
}

.screen-body {
  position: relative;
  z-index: 1;
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(300px, 23%) 1fr minmax(300px, 23%);
  gap: 14px;
}

.col {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
}

.grow {
  flex: 1;
}

.apply-panel {
  flex: none;
  height: 236px;
}

.center {
  gap: 8px;
}

.map-crumb {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 30px;
  padding-left: 4px;
  font-size: 12px;
}

.crumb {
  padding: 2px 8px;
  color: rgba(170, 210, 245, 0.75);
  background: transparent;
  border: 1px solid transparent;
  cursor: pointer;
  font-size: 12px;
}

.crumb.is-current {
  color: #8ff0ff;
  border-color: rgba(53, 214, 255, 0.45);
  background: rgba(12, 60, 100, 0.45);
}

.crumb-sep {
  color: rgba(120, 170, 210, 0.45);
}

.crumb-tip {
  margin-left: auto;
  color: rgba(140, 185, 225, 0.5);
}

.map-wrap {
  position: relative;
  flex: 1;
  min-height: 0;
}

.map-backdrop {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}

.map-backdrop svg {
  width: 100%;
  height: 100%;
  display: block;
}

.map-tip {
  position: fixed;
  z-index: 30;
  min-width: 168px;
  padding: 10px 12px;
  pointer-events: none;
  background: linear-gradient(180deg, rgba(10, 42, 74, 0.96), rgba(5, 22, 40, 0.96));
  border: 1px solid rgba(53, 214, 255, 0.45);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45), inset 0 0 24px rgba(24, 120, 200, 0.25);
  transform: translateY(-50%);
}

.map-tip::before {
  content: '';
  position: absolute;
  left: 0;
  top: 8px;
  bottom: 8px;
  width: 2px;
  background: linear-gradient(180deg, #35d6ff, transparent);
}

.tip-name {
  margin: 0 0 6px;
  font-size: 13px;
  font-weight: 600;
  color: #eaf7ff;
  letter-spacing: 0.04em;
}

.tip-row {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: rgba(178, 212, 240, 0.85);
  line-height: 20px;
}

.tip-row b {
  margin-left: auto;
  padding-left: 14px;
  font-size: 14px;
  color: #8ff0ff;
  font-variant-numeric: tabular-nums;
}

.k {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  display: inline-block;
}

.k-cyan { background: #35d6ff; }
.k-amber { background: #ffb64d; }
.k-red { background: #ff6b6b; }

.map-foot {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 1px;
  height: 68px;
  flex: none;
  background: linear-gradient(90deg, transparent, rgba(64, 158, 255, 0.25), transparent);
  border-top: 1px solid rgba(64, 158, 255, 0.2);
  border-bottom: 1px solid rgba(64, 158, 255, 0.12);
}

.foot-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  background: rgba(6, 26, 48, 0.6);
}

.foot-label {
  font-size: 11px;
  color: rgba(140, 185, 225, 0.65);
  letter-spacing: 0.04em;
}

.foot-value {
  font-size: 22px;
  font-weight: 700;
  color: #eaf7ff;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 0 14px rgba(53, 214, 255, 0.4);
}

.foot-value em {
  margin-left: 3px;
  font-size: 11px;
  font-style: normal;
  font-weight: 400;
  color: rgba(150, 195, 230, 0.7);
}

.foot-value.is-amber { color: #ffc36b; text-shadow: 0 0 14px rgba(255, 179, 71, 0.35); }
.foot-value.is-red { color: #ff9188; text-shadow: 0 0 14px rgba(255, 107, 107, 0.35); }
.foot-value.is-green { color: #7ef0c8; text-shadow: 0 0 14px rgba(55, 224, 176, 0.35); }

.todo-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

.todo-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px 10px 8px;
  text-align: left;
  background: rgba(9, 36, 64, 0.7);
  border: 1px solid rgba(64, 158, 255, 0.2);
  cursor: pointer;
  transition: border-color 0.18s, transform 0.18s;
}

.todo-card:hover {
  transform: translateY(-2px);
  border-color: rgba(53, 214, 255, 0.6);
}

.todo-mark {
  position: absolute;
  right: 8px;
  top: 6px;
  font-size: 11px;
  color: rgba(120, 170, 210, 0.35);
}

.todo-num {
  font-size: 26px;
  font-weight: 700;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}

.todo-label {
  font-size: 11px;
  color: rgba(160, 200, 235, 0.7);
}

.todo-label em {
  margin-left: 2px;
  font-style: normal;
  font-size: 10px;
  opacity: 0.7;
}

.tone-cyan .todo-num { color: #8ff0ff; text-shadow: 0 0 16px rgba(53, 214, 255, 0.45); }
.tone-amber .todo-num { color: #ffc36b; text-shadow: 0 0 16px rgba(255, 179, 71, 0.4); }
.tone-red .todo-num { color: #ff9188; text-shadow: 0 0 16px rgba(255, 107, 107, 0.4); }

.feed {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.feed-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 6px;
  border-bottom: 1px dashed rgba(64, 158, 255, 0.14);
}

.feed-item:last-child {
  border-bottom: 0;
}

.feed-main {
  flex: 1;
  min-width: 0;
}

.feed-title {
  margin: 0;
  font-size: 13px;
  color: #dcefff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.feed-sub {
  margin: 2px 0 0;
  font-size: 11px;
  color: rgba(140, 185, 225, 0.6);
}

.feed-time {
  flex: none;
  font-size: 11px;
  color: rgba(140, 185, 225, 0.55);
  font-variant-numeric: tabular-nums;
}

.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex: none;
}

.dot.is-cyan { background: #35d6ff; box-shadow: 0 0 8px #35d6ff; }
.dot.is-amber { background: #ffb64d; box-shadow: 0 0 8px #ffb64d; }
.dot.is-red { background: #ff6b6b; box-shadow: 0 0 8px #ff6b6b; }

.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 28px 0;
  text-align: center;
  font-size: 12px;
  color: rgba(140, 185, 225, 0.5);
  list-style: none;
}

.empty :deep(svg) {
  opacity: 0.45;
}

.risk {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.risk-bar {
  display: flex;
  height: 10px;
  gap: 2px;
  background: rgba(10, 40, 70, 0.7);
  overflow: hidden;
}

.seg {
  display: block;
  height: 100%;
}

.seg.is-red { background: linear-gradient(90deg, #ff6b6b, #ff9188); }
.seg.is-amber { background: linear-gradient(90deg, #ffb64d, #ffd08a); }
.seg.is-cyan { background: linear-gradient(90deg, #35a8ee, #8ff0ff); }

.risk-legend {
  display: flex;
  gap: 14px;
  font-size: 11px;
  color: rgba(170, 208, 240, 0.8);
}

.risk-legend span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.risk-note {
  margin: 0;
  font-size: 11px;
  color: rgba(140, 185, 225, 0.55);
}

.rank {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.rank-item {
  display: grid;
  grid-template-columns: 18px 62px 1fr 30px;
  align-items: center;
  gap: 8px;
  font-size: 12px;
}

.rank-no {
  display: grid;
  place-items: center;
  width: 16px;
  height: 16px;
  font-size: 10px;
  color: rgba(160, 200, 235, 0.7);
  border: 1px solid rgba(64, 158, 255, 0.3);
}

.rank-no.is-top {
  color: #06182c;
  background: linear-gradient(180deg, #8ff0ff, #35b6ff);
  border-color: transparent;
  font-weight: 700;
}

.rank-name {
  color: rgba(210, 235, 255, 0.9);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rank-bar {
  display: block;
  height: 5px;
  background: rgba(10, 40, 70, 0.85);
}

.rank-bar i {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, rgba(53, 168, 238, 0.5), #8ff0ff);
  box-shadow: 0 0 8px rgba(53, 214, 255, 0.5);
}

.rank-val {
  text-align: right;
  color: #8ff0ff;
  font-variant-numeric: tabular-nums;
}

.screen-foot {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 22px;
  padding: 0 4px;
  font-size: 11px;
  color: rgba(120, 165, 205, 0.55);
  flex: none;
}

.foot-sep {
  opacity: 0.5;
}

.foot-right {
  margin-left: auto;
}

@media (max-width: 1500px) {
  .head-title-main { font-size: 22px; }
  .foot-value { font-size: 19px; }
}
</style>

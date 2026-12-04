<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import dayjs from 'dayjs'
import { monitorApi, pondApi } from '@/api/farm'
import { weatherApi } from '@/api/weather'
import { adminApi } from '@/api/admin'
import { useAuthStore } from '@/stores/auth'
import type { Alert, Pond, PondApply, PondRealtime, Weather } from '@/api/types'
import type { EChartsOption } from 'echarts'
import { num } from '@/utils/format'
import { aggregateRegions, belongsToRegion, type RegionItem, type RegionStat } from '@/utils/screenRegions'
import { scaleBarLength } from '@/utils/screenGeo'
import { allRegionFeatures, jiangxiGeo, loadCityGeo, type GeoCollection } from '@/assets/geo'
import TechPanel from '@/components/screen/TechPanel.vue'
import ScreenMap from '@/components/screen/ScreenMap.vue'
import EChart from '@/components/base/EChart.vue'
import AppIcon from '@/components/base/AppIcon.vue'

const router = useRouter()
const auth = useAuthStore()

const ponds = ref<Pond[]>([])
const compare = ref<PondRealtime[]>([])
const alerts = ref<Alert[]>([])
const applications = ref<PondApply[]>([])
const now = ref(dayjs())
const weather = ref<Weather | null>(null)
const selectedStat = ref<RegionStat | null>(null)
const mapLevel = ref<'province' | 'city'>('province')
const selectedCityCode = ref<string | null>(null)
const selectedCountyCode = ref<string | null>(null)
const hover = ref<{ stat: RegionStat; x: number; y: number } | null>(null)
const mapKmPerPixel = ref<number | null>(null)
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
const userLabel = computed(() => auth.displayName.split('·').pop() || auth.displayName)
const userInitial = computed(() => userLabel.value.slice(0, 1))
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
    hover.value = null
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
const scaleBar = computed(() => (mapKmPerPixel.value ? scaleBarLength(mapKmPerPixel.value, 120) : null))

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

const warningBadge = computed(() => (kpis.value.warnings > 99 ? '99+' : String(kpis.value.warnings)))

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
    .slice(0, 3),
)

const alertList = computed(() =>
  [...scopedPendingAlerts.value].sort((a, b) => (a.pondTime < b.pondTime ? 1 : -1)).slice(0, 3),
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
    if (pondList[0]) {
      try {
        weather.value = await weatherApi.current(pondList[0].id)
      } catch {
        weather.value = null
      }
    }
  } catch (error) {
    console.error('大屏数据加载失败', error)
  }
}

function handleSelect(stat: RegionStat) {
  if (mapLevel.value === 'province') {
    selectedCityCode.value = stat.adcode
    selectedCountyCode.value = null
    selectedStat.value = null
    mapLevel.value = 'city'
    return
  }
  selectedCountyCode.value = selectedCountyCode.value === stat.adcode ? null : stat.adcode
  selectedStat.value = selectedCountyCode.value ? stat : null
}

function goProvince() {
  mapLevel.value = 'province'
  selectedCityCode.value = null
  selectedCountyCode.value = null
  selectedStat.value = null
}

function closeCityCard() {
  selectedStat.value = null
  selectedCountyCode.value = null
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') closeCityCard()
}

onMounted(() => {
  load()
  window.addEventListener('keydown', onKeydown)
  timer = window.setInterval(load, 10000)
  clockTimer = window.setInterval(() => (now.value = dayjs()), 1000)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  if (timer) window.clearInterval(timer)
  if (clockTimer) window.clearInterval(clockTimer)
})
</script>

<template>
  <div class="screen">
    <div class="screen-bg" />
    <div class="screen-shade" />

    <header class="screen-head">
      <button type="button" class="brand" @click="router.push('/admin/overview')">
        <img src="/assets/brand/app-icon.svg" alt="AquaGuard" class="brand-mark" />
        <span class="brand-copy">
          <b>AquaGuard</b>
          <small>智慧鱼塘</small>
        </span>
      </button>

      <div class="province">
        <AppIcon name="pin" :size="14" />
        <span>{{ scopeLabel }}</span>
        <AppIcon name="chevron-down" :size="12" />
      </div>

      <div class="heading">
        <strong>智慧鱼塘 · 江西省运营中心</strong>
        <small>AQUAGUARD · JIANGXI SMART POND OPERATION CENTER</small>
      </div>

      <div class="top-meta">
        <span v-if="weather" class="meta-item weather">
          <span class="meta-sun">☀</span>
          <b>{{ Math.round(weather.temperature) }}°C</b>
          <small>{{ weather.text }}</small>
        </span>
        <span class="meta-item clock">
          <AppIcon name="clock" :size="15" />
          <b>{{ now.format('HH:mm:ss') }}</b>
          <small>{{ now.format('M月D日 dddd') }}</small>
        </span>
        <button type="button" class="notice" aria-label="查看告警" @click="router.push('/admin/alerts')">
          <AppIcon name="bell" :size="18" />
          <i>{{ warningBadge }}</i>
        </button>
        <button type="button" class="user" @click="router.push('/admin/overview')">
          <span class="user-avatar">{{ userInitial }}</span>
          <span class="user-copy">
            <b>{{ userLabel }}</b>
            <small>管理员</small>
          </span>
        </button>
      </div>
    </header>

    <main class="dashboard">
      <aside class="left-col">
        <TechPanel title="待办事项" sub="TO-DO" :badge="kpis.todo" class="todo-panel">
          <div class="todo-metrics">
            <button
              v-for="card in todoCards"
              :key="card.label"
              type="button"
              class="todo-metric"
              :data-tone="card.tone"
              @click="router.push(card.route)"
            >
              <strong>{{ card.value }}</strong>
              <span>{{ card.label }}</span>
            </button>
          </div>
        </TechPanel>

        <TechPanel title="鱼塘申请" sub="APPLICATIONS" :badge="applyList.length" class="apply-panel">
          <ul class="feed">
            <li v-for="item in applyList" :key="item.id">
              <i class="feed-dot" :class="item.applyType === 'create' ? 'is-cyan' : 'is-red'" />
              <div class="feed-copy">
                <b>{{ item.pondName || `申请 #${item.id}` }}</b>
                <small>{{ item.applyTypeDesc }} · {{ item.ownerName || '—' }}</small>
              </div>
              <time>{{ shortTime(item.applyTime) }}</time>
            </li>
            <li v-if="!applyList.length" class="feed-empty">暂无待审申请</li>
          </ul>
        </TechPanel>

        <TechPanel title="异常处置" sub="ALERTS" :badge="scopedPendingAlerts.length" class="alert-panel">
          <ul class="feed">
            <li v-for="item in alertList" :key="item.id">
              <i class="feed-dot" :class="item.level === 'urgent' ? 'is-red' : 'is-gold'" />
              <div class="feed-copy">
                <b>{{ item.message }}</b>
                <small>{{ pondAddress(item.pondId) || '—' }} · {{ item.levelDesc }}</small>
              </div>
              <time>{{ shortTime(item.pondTime) }}</time>
            </li>
            <li v-if="!alertList.length" class="feed-empty">暂无待处理异常</li>
          </ul>
        </TechPanel>
      </aside>

      <section class="map-stage" aria-label="江西省运营地图">
        <div class="map-tools">
          <button
            type="button"
            class="crumb"
            :class="{ active: mapLevel === 'province' }"
            @click="goProvince"
          >
            江西省
          </button>
          <template v-if="mapLevel === 'city'">
            <span class="crumb-sep">›</span>
            <span class="crumb current">{{ selectedCityName }}</span>
            <button type="button" class="crumb-back" @click="goProvince">返回全省</button>
          </template>
        </div>

        <div class="map-aura" />
        <ScreenMap
          :geo="currentGeo"
          :map-name="currentMapName"
          :stats="mapStats"
          :selected-code="selectedCode"
          :level="mapLevel"
          @select="handleSelect"
          @hover="hover = $event"
          @blank="closeCityCard"
          @scale="mapKmPerPixel = $event"
        />
        <div class="map-vignette" />

        <div
          v-if="hover && hover.stat.adcode !== selectedStat?.adcode"
          class="map-tip"
          :style="{ left: `${hover.x + 18}px`, top: `${hover.y - 12}px` }"
        >
          <b>{{ hover.stat.name }}</b>
          <span>已获批<i class="k-cyan">{{ hover.stat.approved }}<small>口</small></i></span>
          <span>待办事件<i class="k-gold">{{ hover.stat.pending }}<small>条</small></i></span>
          <span>待处理预警<i class="k-red">{{ hover.stat.warnings }}<small>条</small></i></span>
        </div>

        <div v-if="selectedStat" class="city-card" @click.stop>
          <button type="button" class="city-close" aria-label="关闭" @click="closeCityCard">×</button>
          <div class="city-title">{{ selectedStat.name }} <span>▥</span></div>
          <div class="city-metric"><i />鱼塘总数 <b>{{ selectedStat.approved }}</b></div>
          <div class="city-metric"><i class="mint" />待办事件 <b>{{ selectedStat.pending }}</b></div>
          <div class="city-metric"><i class="coral" />风险预警 <b>{{ selectedStat.warnings }}</b></div>
          <button type="button" class="city-detail" @click="goProvince">返回全省　›</button>
        </div>

        <div class="map-foot">
          <span>◈　N</span>
          <span v-if="scaleBar" class="map-scale">
            <i :style="{ width: `${scaleBar.pixels}px` }" />{{ scaleBar.km }} km
          </span>
          <small>GIS TERRAIN · 3D VIEW</small>
        </div>
        <div class="map-hint">
          {{ mapLevel === 'province' ? '点击城市进入设区市地图' : '点击县区查看运营详情' }}
        </div>
      </section>

      <aside class="right-col">
        <TechPanel title="风险构成" sub="RISK MIX" class="risk-panel">
          <template #actions><button type="button" class="panel-more" @click="router.push('/admin/alerts')">更多 ›</button></template>
          <div class="risk-bar">
            <span class="is-red" :style="{ flex: levelCounts.urgent || 0.001 }" />
            <span class="is-gold" :style="{ flex: levelCounts.warn || 0.001 }" />
            <span class="is-cyan" :style="{ flex: levelCounts.info || 0.001 }" />
          </div>
          <div class="risk-legend">
            <span><i class="k-red" />高危 {{ levelCounts.urgent }}</span>
            <span><i class="k-gold" />中危 {{ levelCounts.warn }}</span>
            <span><i class="k-cyan" />低危 {{ levelCounts.info }}</span>
          </div>
          <p class="risk-note">当前 {{ scopeLabel }} · 待处理 {{ riskTotal }} 条预警</p>
        </TechPanel>

        <TechPanel title="区域排行" sub="REGION RANKING" class="ranking-panel">
          <template #actions><span class="panel-more">更多 ›</span></template>
          <ol class="ranking">
            <li v-for="(item, index) in ranking" :key="item.adcode">
              <b>{{ index + 1 }}</b>
              <span>{{ item.name }}</span>
              <em><i :style="{ width: `${(item.approved / rankingMax) * 100}%` }" /></em>
              <strong>{{ item.approved }}</strong>
            </li>
            <li v-if="!ranking.length" class="feed-empty">暂无数据</li>
          </ol>
        </TechPanel>

        <TechPanel title="溶氧趋势" sub="DO TREND" :badge="`${scopedCompare.length}口`" class="trend-panel">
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

    <footer class="kpis">
      <div class="kpi">
        <span class="kpi-icon"><AppIcon name="grid" :size="22" /></span>
        <span class="kpi-copy"><small>已接入鱼塘</small><strong>{{ kpis.approved }}<i>口</i></strong></span>
      </div>
      <div class="kpi">
        <span class="kpi-icon"><AppIcon name="plus" :size="22" /></span>
        <span class="kpi-copy"><small>待办事件</small><strong class="gold">{{ kpis.todo }}<i>条</i></strong></span>
      </div>
      <div class="kpi">
        <span class="kpi-icon"><AppIcon name="bell" :size="22" /></span>
        <span class="kpi-copy"><small>待处理预警</small><strong class="red">{{ kpis.warnings }}<i>条</i></strong></span>
      </div>
      <div class="kpi">
        <span class="kpi-icon"><AppIcon name="check-circle" :size="22" /></span>
        <span class="kpi-copy"><small>增氧机运行</small><strong class="cyan">{{ kpis.running }}<i>台</i></strong></span>
      </div>
      <div class="kpi">
        <span class="kpi-icon"><AppIcon name="droplet" :size="22" /></span>
        <span class="kpi-copy"><small>平均溶氧</small><strong>{{ kpis.avgDo }}<i>mg/L</i></strong></span>
      </div>
    </footer>

    <div class="wave wave1" />
    <div class="wave wave2" />
  </div>
</template>

<style scoped>
.screen {
  --screen-cyan: #20d9f5;
  --screen-mint: #19ddbb;
  --screen-gold: #ffbd55;
  --screen-red: #ff6577;
  --screen-text: #f3fbff;
  --screen-muted: #a8c9e2;
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100vh;
  min-height: 810px;
  padding: 0 1.25% 62px;
  overflow: hidden;
  color: var(--screen-text);
  background: #031b36;
  font-family: Inter, "Noto Sans SC", "Microsoft YaHei", sans-serif;
}

.screen-bg,
.screen-shade {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.screen-bg {
  background: url('/assets/screen/jiangxi-cloudsea.png') center 46% / cover no-repeat;
  filter: saturate(1.08) brightness(1.04);
}

.screen-shade {
  background:
    linear-gradient(180deg, rgba(1, 34, 72, 0.07), rgba(1, 31, 64, 0.06) 35%, rgba(1, 22, 48, 0.3) 100%),
    radial-gradient(ellipse at 50% 46%, transparent 30%, rgba(0, 25, 55, 0.12) 85%);
}

.screen-head {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  height: 84px;
  flex: none;
  border-bottom: 1px solid rgba(113, 226, 255, 0.26);
  background: linear-gradient(180deg, rgba(0, 77, 132, 0.25), rgba(0, 55, 104, 0.1));
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 218px;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.brand-mark {
  width: 42px;
  height: 42px;
  border-radius: 12px;
  box-shadow: 0 0 22px rgba(0, 201, 255, 0.46);
}

.brand-copy b,
.brand-copy small {
  display: block;
}

.brand-copy b {
  font-size: 17px;
  letter-spacing: 0.2px;
}

.brand-copy small {
  margin-top: 1px;
  color: #c1e4f5;
  font-size: 10px;
  letter-spacing: 1px;
}

.province {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 38px;
  padding: 0 14px;
  border: 1px solid rgba(117, 223, 255, 0.4);
  border-radius: 22px;
  background: rgba(10, 91, 145, 0.4);
  color: #eafaff;
  font-size: 13px;
  font-weight: 700;
}

.heading {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  text-align: center;
  white-space: nowrap;
}

.heading strong {
  display: block;
  font-size: 25px;
  letter-spacing: 3px;
  text-shadow: 0 0 15px rgba(83, 223, 255, 0.85);
}

.heading small {
  display: block;
  margin-top: 3px;
  color: #b8e6fa;
  font-size: 10px;
  letter-spacing: 2px;
}

.top-meta {
  display: flex;
  align-items: center;
  gap: 17px;
  margin-left: auto;
  font-size: 13px;
  font-weight: 600;
}

.meta-item {
  display: flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
}

.meta-item small {
  color: #b8d9ea;
  font-size: 10px;
  font-weight: 400;
}

.meta-sun {
  color: var(--screen-gold);
  font-size: 21px;
  line-height: 1;
}

.notice {
  position: relative;
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border: 0;
  background: transparent;
  color: #c9f6ff;
  cursor: pointer;
}

.notice i {
  position: absolute;
  top: -5px;
  right: -8px;
  padding: 1px 4px;
  border-radius: 10px;
  background: #ff5367;
  color: #fff;
  font-size: 9px;
  font-style: normal;
  line-height: 14px;
}

.user {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 0 0 14px;
  border: 0;
  border-left: 1px solid rgba(123, 223, 255, 0.34);
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.user-avatar {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: linear-gradient(145deg, #77edff, #117fc5);
  color: #06345c;
  font-size: 13px;
  font-weight: 800;
}

.user-copy b,
.user-copy small {
  display: block;
}

.user-copy b {
  font-size: 13px;
}

.user-copy small {
  margin-top: 1px;
  color: #b8d9ea;
  font-size: 10px;
}

.dashboard {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: minmax(300px, 25%) minmax(0, 1fr) minmax(300px, 25%);
  gap: 14px;
  flex: 1;
  min-height: 0;
  padding: 18px 0 12px;
}

.left-col,
.right-col {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
  min-height: 0;
}

.todo-panel {
  flex: 0 0 146px;
}

.apply-panel {
  flex: 1;
}

.alert-panel {
  flex: 1.15;
}

.todo-metrics {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  height: 100%;
}

.todo-metric {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 5px;
  border: 0;
  border-right: 1px solid rgba(125, 231, 255, 0.17);
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.todo-metric:last-child {
  border-right: 0;
}

.todo-metric strong {
  font-size: 32px;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}

.todo-metric span {
  color: #d5f0ff;
  font-size: 13px;
}

.todo-metric[data-tone='cyan'] strong { color: var(--screen-cyan); }
.todo-metric[data-tone='amber'] strong { color: var(--screen-gold); }
.todo-metric[data-tone='red'] strong { color: var(--screen-red); }

.feed {
  list-style: none;
  margin: 0;
  padding: 2px 14px;
}

.feed li {
  display: flex;
  align-items: center;
  gap: 9px;
  min-height: 58px;
  padding: 9px 2px;
  border-bottom: 1px solid rgba(125, 231, 255, 0.13);
}

.feed li:last-child {
  border-bottom: 0;
}

.feed-dot {
  width: 8px;
  height: 8px;
  flex: none;
  border-radius: 50%;
  background: var(--screen-cyan);
  box-shadow: 0 0 10px var(--screen-cyan);
}

.feed-dot.is-cyan { background: var(--screen-cyan); box-shadow: 0 0 10px var(--screen-cyan); }
.feed-dot.is-gold { background: var(--screen-gold); box-shadow: 0 0 10px var(--screen-gold); }
.feed-dot.is-red { background: var(--screen-red); box-shadow: 0 0 10px var(--screen-red); }

.feed-copy {
  flex: 1;
  min-width: 0;
}

.feed-copy b,
.feed-copy small {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.feed-copy b {
  color: #f4fcff;
  font-size: 13.5px;
  font-weight: 600;
}

.feed-copy small {
  margin-top: 3px;
  color: #badcee;
  font-size: 11.5px;
}

.feed time {
  flex: none;
  color: #c6e2f1;
  font-size: 11px;
}

.feed-empty {
  justify-content: center;
  color: #9dc4dc;
  font-size: 12px;
}

.map-stage {
  position: relative;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.map-tools {
  position: absolute;
  top: 12px;
  left: 5%;
  z-index: 3;
  display: flex;
  align-items: center;
  gap: 6px;
}

.map-tools button,
.crumb.current {
  padding: 8px 15px;
  border: 1px solid rgba(120, 231, 255, 0.27);
  border-radius: 20px;
  background: rgba(6, 62, 109, 0.62);
  color: #dff8ff;
  font-family: inherit;
  font-size: 13px;
  font-weight: 600;
}

.map-tools button {
  cursor: pointer;
}

.map-tools button.active {
  background: #08bde4;
  box-shadow: 0 0 16px rgba(0, 200, 255, 0.6);
  color: #fff;
}

.crumb.current {
  background: rgba(8, 189, 228, 0.16);
  border-color: rgba(84, 240, 255, 0.5);
  color: #ffffff;
}

.crumb-sep {
  color: rgba(170, 228, 255, 0.62);
  font-size: 14px;
}

.map-tools .crumb-back {
  padding: 7px 11px;
  border-color: rgba(84, 240, 255, 0.25);
  background: transparent;
  color: #8beeff;
}

.map-tools .crumb-back:hover {
  background: rgba(8, 189, 228, 0.18);
}

.map-aura {
  position: absolute;
  top: 16%;
  left: 10%;
  width: 80%;
  height: 70%;
  border-radius: 50%;
  background: radial-gradient(ellipse, rgba(0, 205, 255, 0.22), rgba(0, 110, 190, 0.08) 48%, transparent 72%);
  filter: blur(15px);
  pointer-events: none;
}

.map-stage :deep(.screen-map) {
  position: absolute;
  inset: 26px 0 8px;
}

.map-vignette {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(ellipse at 50% 55%, transparent 42%, rgba(0, 20, 45, 0.12) 100%);
}

.map-tip {
  position: fixed;
  z-index: 7;
  min-width: 150px;
  padding: 10px 12px;
  border: 1px solid rgba(64, 234, 255, 0.65);
  border-radius: 10px;
  background: rgba(2, 39, 72, 0.94);
  box-shadow: 0 0 22px rgba(0, 207, 255, 0.25);
  pointer-events: none;
}

.map-tip b {
  display: block;
}

.map-tip b {
  margin-bottom: 6px;
  font-size: 15px;
}

.map-tip span {
  display: flex;
  justify-content: space-between;
  gap: 18px;
  color: #b8ddec;
  font-size: 11px;
  line-height: 1.8;
}

.map-tip i {
  font-style: normal;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.map-tip i small {
  margin-left: 3px;
  color: #b8ddec;
  font-size: 10px;
  font-weight: 400;
}

.k-cyan { color: var(--screen-cyan); }
.k-gold { color: var(--screen-gold); }
.k-red { color: var(--screen-red); }

.city-card {
  position: absolute;
  z-index: 8;
  top: 33%;
  left: 52%;
  width: 205px;
  padding: 13px 14px 12px;
  border: 1px solid #40eaff;
  border-radius: 12px;
  background: linear-gradient(145deg, rgba(0, 69, 112, 0.97), rgba(0, 35, 75, 0.97));
  box-shadow: 0 0 25px rgba(0, 207, 255, 0.47), inset 0 0 20px rgba(0, 169, 219, 0.13);
}

.city-close {
  position: absolute;
  top: 5px;
  right: 7px;
  border: 0;
  background: transparent;
  color: #bdefff;
  font-size: 20px;
  cursor: pointer;
}

.city-title {
  margin-bottom: 13px;
  font-size: 19px;
  font-weight: 800;
}

.city-title span {
  margin-left: 7px;
  color: #62efff;
}

.city-metric {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 9px 0;
  color: #d7f3ff;
  font-size: 12px;
}

.city-metric i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--screen-cyan);
  box-shadow: 0 0 8px var(--screen-cyan);
}

.city-metric i.mint { background: #9bffcb; box-shadow: 0 0 8px #9bffcb; }
.city-metric i.coral { background: #ff7484; box-shadow: 0 0 8px #ff7484; }

.city-metric b {
  margin-left: auto;
  color: #fff;
  font-size: 15px;
}

.city-detail {
  width: 100%;
  margin-top: 6px;
  padding: 7px;
  border: 1px solid rgba(92, 236, 255, 0.4);
  border-radius: 18px;
  background: rgba(11, 131, 183, 0.67);
  color: #fff;
  font-family: inherit;
  font-size: 12px;
  cursor: pointer;
}

.map-foot {
  position: absolute;
  right: 7%;
  bottom: 4px;
  left: 7%;
  z-index: 3;
  display: flex;
  align-items: center;
  gap: 22px;
  color: #c6eafa;
  font-size: 10px;
}

.map-scale {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  font-variant-numeric: tabular-nums;
}

.map-scale i {
  height: 6px;
  border: 1px solid #c6eafa;
  border-top: 0;
}

.map-foot small {
  margin-left: auto;
  color: #87cce9;
  letter-spacing: 1px;
}

.map-hint {
  position: absolute;
  right: 6%;
  bottom: 28px;
  color: #c8eef9;
  font-size: 12px;
  opacity: 0.8;
}

.right-col .risk-panel {
  flex: 0 0 137px;
}

.right-col .ranking-panel {
  flex: 0 0 220px;
}

.right-col .trend-panel {
  flex: 1;
}

.panel-more {
  padding: 0;
  border: 0;
  background: transparent;
  color: #8beeff;
  font-family: inherit;
  font-size: 13px;
  cursor: pointer;
}

.risk-bar {
  display: flex;
  height: 10px;
  margin: 14px 15px 8px;
  overflow: hidden;
  border-radius: 9px;
  background: #0a3358;
}

.risk-bar span {
  min-width: 2px;
}

.risk-bar .is-red { background: var(--screen-red); }
.risk-bar .is-gold { background: var(--screen-gold); }
.risk-bar .is-cyan { background: var(--screen-cyan); }

.risk-legend {
  display: flex;
  justify-content: space-around;
  padding: 0 10px;
  color: #d9f0fb;
  font-size: 12px;
}

.risk-legend span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.risk-legend i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}

.risk-legend span:nth-child(1) { color: #ff7788; }
.risk-legend span:nth-child(2) { color: #ffc15e; }
.risk-legend span:nth-child(3) { color: #54e9ff; }

.risk-note {
  margin: 9px 15px;
  color: #c7e4f2;
  font-size: 12px;
}

.ranking {
  display: flex;
  flex-direction: column;
  gap: 0;
  margin: 0;
  padding: 8px 15px;
  list-style: none;
}

.ranking li {
  display: grid;
  grid-template-columns: 18px 58px minmax(0, 1fr) 24px;
  align-items: center;
  gap: 9px;
  height: 34px;
  font-size: 13.5px;
}

.ranking li > b {
  color: #7ee9ff;
  font-weight: 700;
}

.ranking li > span {
  color: #f0fbff;
  white-space: nowrap;
}

.ranking li > em {
  display: block;
  height: 8px;
  overflow: hidden;
  border-radius: 8px;
  background: #06446f;
}

.ranking li > em i {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #04a7e8, #56f5ff);
  box-shadow: 0 0 9px #00cfff;
}

.ranking li > strong {
  color: #a8f8ff;
  font-size: 13.5px;
  text-align: right;
}

.trend-select {
  max-width: 120px;
  height: 28px;
  padding: 0 8px;
  border: 1px solid rgba(91, 214, 255, 0.5);
  border-radius: var(--radius-sm);
  outline: none;
  background: linear-gradient(180deg, rgba(4, 39, 72, 0.9), rgba(2, 25, 50, 0.9));
  color: #c9f3ff;
  font-family: inherit;
  font-size: 10.5px;
  font-weight: 500;
  appearance: none;
  -webkit-appearance: none;
  -moz-appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' viewBox='0 0 12 12' fill='none'%3E%3Cpath d='M2 4.5L6 8.5L10 4.5' stroke='%2387cce9' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 6px center;
  padding-right: 22px;
  cursor: pointer;
  transition: all 0.2s ease;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.15), inset 0 1px 0 rgba(255, 255, 255, 0.1);
}

.trend-select:hover {
  border-color: rgba(64, 234, 255, 0.8);
  background: linear-gradient(180deg, rgba(8, 55, 95, 0.9), rgba(4, 35, 65, 0.9));
  box-shadow: 0 2px 6px rgba(0, 207, 255, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.15);
}

.trend-select:focus {
  border-color: rgba(64, 234, 255, 1);
  box-shadow: 0 0 0 2px rgba(64, 234, 255, 0.3), 0 2px 8px rgba(0, 0, 0, 0.2);
}

.kpis {
  position: relative;
  z-index: 2;
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  height: 104px;
  flex: none;
  margin: 0;
  border: 1px solid rgba(72, 223, 255, 0.47);
  border-radius: 14px;
  background: linear-gradient(100deg, rgba(0, 79, 133, 0.83), rgba(0, 48, 98, 0.83));
  box-shadow: 0 0 28px rgba(0, 189, 245, 0.2), inset 0 1px 0 rgba(197, 250, 255, 0.2);
  backdrop-filter: blur(14px);
}

.kpi {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 13px;
}

.kpi:not(:last-child)::after {
  content: '';
  position: absolute;
  top: 22%;
  right: 0;
  width: 1px;
  height: 56%;
  background: rgba(120, 233, 255, 0.27);
}

.kpi-icon {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border: 1px solid rgba(84, 234, 255, 0.4);
  border-radius: 50%;
  background: radial-gradient(circle, rgba(24, 217, 238, 0.47), rgba(0, 133, 201, 0.33));
  color: #61f3ff;
  box-shadow: 0 0 17px rgba(0, 207, 255, 0.33);
}

.kpi-copy small,
.kpi-copy strong {
  display: block;
}

.kpi-copy small {
  color: #e0f7ff;
  font-size: 13px;
}

.kpi-copy strong {
  margin-top: 2px;
  font-size: 27px;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
}

.kpi-copy strong i {
  margin-left: 2px;
  font-size: 11px;
  font-style: normal;
  font-weight: 400;
}

.kpi-copy .gold { color: var(--screen-gold); }
.kpi-copy .red { color: var(--screen-red); }
.kpi-copy .cyan { color: var(--screen-cyan); }

.wave {
  position: absolute;
  z-index: 3;
  bottom: -35px;
  left: -5%;
  width: 110%;
  height: 80px;
  border-radius: 50% 50% 0 0;
  pointer-events: none;
}

.wave1 {
  border-top: 3px solid #27dffb;
  box-shadow: 0 -8px 24px rgba(0, 191, 255, 0.47);
  transform: rotate(-1.5deg);
}

.wave2 {
  bottom: -50px;
  border-top: 2px solid #8cf7ff;
  opacity: 0.6;
  transform: rotate(1.5deg);
}

@media (max-width: 1500px) {
  .screen {
    padding-right: 10px;
    padding-left: 10px;
  }

  .dashboard {
    grid-template-columns: minmax(250px, 25%) minmax(0, 1fr) minmax(250px, 25%);
    gap: 9px;
    padding-top: 10px;
  }

  .heading strong { font-size: 20px; }
  .top-meta { gap: 9px; }
  .brand { width: 190px; }
  .left-col,
  .right-col { gap: 10px; }
  .todo-panel { flex-basis: 132px; }
  .feed li { min-height: 48px; padding: 6px 2px; }
  .feed-copy b { font-size: 13px; }
  .feed-copy small { margin-top: 2px; font-size: 11px; }
}

@media (max-width: 1100px) {
  .screen {
    height: auto;
    min-height: 100vh;
    overflow: auto;
    padding: 0 12px 30px;
  }

  .screen-head {
    height: auto;
    min-height: 72px;
    flex-wrap: wrap;
    gap: 10px;
    padding: 10px 0;
  }

  .brand { width: auto; }
  .heading {
    position: static;
    order: 3;
    width: 100%;
    transform: none;
  }
  .heading strong { font-size: 18px; }
  .heading small { font-size: 8px; }
  .top-meta { gap: 8px; }
  .weather { display: none; }

  .dashboard {
    display: flex;
    flex-direction: column;
    min-height: 0;
    padding-top: 12px;
  }

  .map-stage {
    min-height: 620px;
    order: -1;
  }

  .left-col,
  .right-col {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }

  .alert-panel,
  .trend-panel {
    grid-column: span 2;
  }

  .kpis {
    grid-template-columns: repeat(2, 1fr);
    height: auto;
    padding: 12px 0;
  }

  .kpi { min-height: 70px; }
  .kpi::after { display: none; }
}
</style>

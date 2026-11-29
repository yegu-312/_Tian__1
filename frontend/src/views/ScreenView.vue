<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import dayjs from 'dayjs'
import { alertApi, electricityApi, monitorApi, pondApi } from '@/api/farm'
import type { Alert, ElectricityCost, Pond, PondRealtime } from '@/api/types'
import type { EChartsOption } from 'echarts'
import { buildLevelPie } from '@/utils/charts'
import { clockTime, doLevel, money, num } from '@/utils/format'
import EChart from '@/components/base/EChart.vue'
import AppIcon from '@/components/base/AppIcon.vue'
import PondMap, { type PondPin } from '@/components/charts/PondMap.vue'

const router = useRouter()

const ponds = ref<Pond[]>([])
const compare = ref<PondRealtime[]>([])
const alerts = ref<Alert[]>([])
const cost = ref<ElectricityCost | null>(null)
const now = ref(dayjs())
const online = ref(false)
const mapMode = ref<'city' | 'province'>('city')

let timer: number | null = null
let clockTimer: number | null = null

const palette = ['#2fd0bb', '#4b9cf5', '#e8b23a', '#e2665b', '#9b8cf0', '#62c37f']

const pondClock = computed(() => (compare.value[0]?.realtime.pondTime ? clockTime(compare.value[0].realtime.pondTime) : '—'))

const kpis = computed(() => {
  const list = compare.value
  const avgDo = list.length ? list.reduce((acc, p) => acc + p.realtime.currentDo, 0) / list.length : 0
  const running = list.filter((p) => p.realtime.aeratorOn).length
  return [
    { label: '接入塘口', value: String(ponds.value.length), unit: '口' },
    { label: '增氧机运行', value: String(running), unit: '台' },
    { label: '平均溶氧', value: num(avgDo), unit: 'mg/L' },
    { label: '今日电费', value: money(cost.value?.today.cost ?? 0), unit: '' },
  ]
})

const levelCounts = computed(() => {
  const counts: Record<string, number> = { urgent: 0, warn: 0, info: 0 }
  alerts.value.forEach((a) => {
    counts[a.level] = (counts[a.level] ?? 0) + 1
  })
  return counts
})

const pieOption = computed(() => buildLevelPie(levelCounts.value, { borderColor: '#0b2329' }))

const rankings = computed(() =>
  [...compare.value]
    .map((p) => ({
      id: p.pondId,
      name: p.pondName,
      do: p.realtime.currentDo,
      level: doLevel(p.realtime.currentDo, p.realtime.thresholds?.safetyFloor ?? 3),
      aerator: p.realtime.aeratorOn,
    }))
    .sort((a, b) => b.do - a.do),
)

/** 地图标记：溶氧等级来自实时数据，档案字段来自塘口列表 */
const pins = computed<PondPin[]>(() =>
  rankings.value.map((item) => {
    const pond = ponds.value.find((p) => p.id === item.id)
    return {
      id: item.id,
      name: item.name,
      do: item.do,
      level: item.level,
      aerator: item.aerator,
      areaMu: pond?.areaMu ?? null,
      species: pond?.species ?? null,
      status: pond?.status ?? null,
    }
  }),
)

const multiOption = computed<EChartsOption>(() => ({
  animationDuration: 300,
  grid: { left: 48, right: 24, top: 36, bottom: 40 },
  tooltip: {
    trigger: 'axis' as const,
    backgroundColor: 'rgba(10,34,40,0.92)',
    borderColor: 'rgba(47,208,187,0.35)',
    textStyle: { color: '#dff3f1', fontSize: 12 },
  },
  legend: {
    top: 4,
    right: 8,
    itemWidth: 10,
    itemHeight: 4,
    textStyle: { color: 'rgba(223,243,241,0.66)', fontSize: 11 },
  },
  xAxis: {
    type: 'category' as const,
    boundaryGap: false,
    axisLine: { lineStyle: { color: 'rgba(255,255,255,0.12)' } },
    axisTick: { show: false },
    axisLabel: { color: 'rgba(223,243,241,0.5)', fontSize: 11, hideOverlap: true },
    data: (compare.value[0]?.realtime.history ?? []).map((p) => {
      const base = compare.value[0]?.realtime
      if (!base) return ''
      return dayjs(base.pondTime)
        .subtract(base.elapsedMinutes, 'minute')
        .add(p.minuteOffset, 'minute')
        .format('HH:mm')
    }),
  },
  yAxis: {
    type: 'value' as const,
    name: 'mg/L',
    scale: true,
    nameTextStyle: { color: 'rgba(223,243,241,0.4)', fontSize: 11 },
    axisLabel: { color: 'rgba(223,243,241,0.5)', fontSize: 11 },
    splitLine: { lineStyle: { color: 'rgba(255,255,255,0.06)' } },
  },
  series: compare.value.map((item, index) => ({
    name: item.pondName,
    type: 'line' as const,
    smooth: 0.25,
    showSymbol: false,
    lineStyle: { width: 1.8, color: palette[index % palette.length] },
    itemStyle: { color: palette[index % palette.length] },
    data: item.realtime.history.map((p) => p.doValue),
  })),
}))

async function load() {
  try {
    const [pondList, alertPage, costData] = await Promise.all([
      pondApi.list(),
      alertApi.list({ size: 20 }),
      electricityApi.cost(),
    ])
    ponds.value = pondList
    alerts.value = alertPage.records
    cost.value = costData
    if (pondList.length) {
      compare.value = await monitorApi.compare(
        pondList.map((p) => p.id),
        { historyLimit: 120 },
      )
    }
    online.value = true
  } catch {
    online.value = false
  }
}

onMounted(() => {
  load()
  timer = window.setInterval(load, 10000)
  clockTimer = window.setInterval(() => {
    now.value = dayjs()
  }, 1000)
})

onBeforeUnmount(() => {
  if (timer) window.clearInterval(timer)
  if (clockTimer) window.clearInterval(clockTimer)
})
</script>

<template>
  <div class="screen">
    <header class="screen-head">
      <div class="row" style="gap: 12px">
        <div class="logo"><AppIcon name="waves" :size="18" /></div>
        <div>
          <div class="screen-title">AquaGuard · 鱼塘溶氧数据大屏</div>
          <div class="screen-sub">江西省智慧水利 · 溶氧实时监测</div>
        </div>
      </div>
      <div class="row" style="gap: 18px">
        <span class="live-pill" :class="{ 'is-off': !online }">
          <i class="dot" />{{ online ? '数据在线' : '连接中断' }}
        </span>
        <span class="screen-clock mono">{{ now.format('YYYY-MM-DD HH:mm:ss') }}</span>
        <button class="ghost-btn" @click="router.back()"><AppIcon name="close" :size="14" /> 退出大屏</button>
      </div>
    </header>

    <div class="kpi-strip">
      <div v-for="kpi in kpis" :key="kpi.label" class="kpi">
        <div class="kpi-label">{{ kpi.label }}</div>
        <div class="kpi-value">
          {{ kpi.value }}<span v-if="kpi.unit" class="kpi-unit">{{ kpi.unit }}</span>
        </div>
      </div>
      <div class="kpi">
        <div class="kpi-label">鱼塘时钟</div>
        <div class="kpi-value mono" style="font-size: 22px">{{ pondClock }}</div>
      </div>
    </div>

    <main class="screen-body">
      <section class="panel ranks">
        <div class="panel-head">塘口溶氧排名</div>
        <ul class="rank-list">
          <li v-for="(item, index) in rankings" :key="item.id">
            <span class="rank-index mono">{{ String(index + 1).padStart(2, '0') }}</span>
            <div class="grow" style="min-width: 0">
              <div class="rank-name truncate">{{ item.name }}</div>
              <div class="rank-bar">
                <i
                  :style="{
                    width: `${Math.min(100, (item.do / 12) * 100)}%`,
                    background:
                      item.level === 'bad' ? '#e2665b' : item.level === 'warn' ? '#e8b23a' : '#2fd0bb',
                  }"
                />
              </div>
            </div>
            <span class="rank-do mono">{{ num(item.do) }}</span>
            <AppIcon v-if="item.aerator" name="fan" :size="13" class="fan-on" />
          </li>
          <li v-if="!rankings.length" class="rank-empty">暂无塘口数据</li>
        </ul>
      </section>

      <div class="center-stack">
        <section class="panel map-panel">
          <div class="panel-head">
            塘口分布与实时状态
            <div class="row" style="gap: 8px">
              <span class="panel-tip">示意位置</span>
              <div class="map-tabs">
                <button :class="{ 'is-on': mapMode === 'city' }" @click="mapMode = 'city'">南昌</button>
                <button :class="{ 'is-on': mapMode === 'province' }" @click="mapMode = 'province'">江西</button>
              </div>
            </div>
          </div>
          <div class="map-box">
            <PondMap :pins="pins" :mode="mapMode" />
          </div>
        </section>

        <section class="panel center">
          <div class="panel-head">
            全塘溶氧趋势
            <span class="panel-tip">最近 2 小时 · 每 10 秒刷新</span>
          </div>
          <EChart :option="multiOption" height="100%" class="chart-fill" />
          <div class="legend-row">
            <span v-for="(item, index) in compare" :key="item.pondId">
              <i :style="{ background: palette[index % palette.length] }" />{{ item.pondName }}
            </span>
          </div>
        </section>
      </div>

      <section class="panel right">
        <div class="panel-head">告警构成</div>
        <EChart :option="pieOption" height="180px" />
        <div class="alert-feed">
          <div v-for="alert in alerts.slice(0, 6)" :key="alert.id" class="feed-item">
            <span
              class="feed-level"
              :style="{
                background:
                  alert.level === 'urgent' ? 'rgba(226,102,91,0.18)' : 'rgba(232,178,58,0.18)',
                color: alert.level === 'urgent' ? '#ff9a90' : '#f0c76a',
              }"
            >
              {{ alert.levelDesc }}
            </span>
            <div class="grow" style="min-width: 0">
              <div class="feed-text truncate">{{ alert.message }}</div>
              <div class="feed-time mono">{{ clockTime(alert.pondTime) }}</div>
            </div>
          </div>
          <div v-if="!alerts.length" class="rank-empty">暂无告警</div>
        </div>
      </section>
    </main>
  </div>
</template>

<style scoped>
.screen {
  --sc-bg: #06181d;
  --sc-panel: rgba(14, 42, 48, 0.72);
  --sc-border: rgba(47, 208, 187, 0.18);
  --sc-text: #dff3f1;
  --sc-muted: rgba(223, 243, 241, 0.55);
  min-height: 100vh;
  background:
    radial-gradient(1200px 600px at 20% -10%, rgba(20, 90, 96, 0.4), transparent 70%),
    radial-gradient(900px 500px at 90% 0%, rgba(16, 68, 92, 0.45), transparent 65%),
    var(--sc-bg);
  color: var(--sc-text);
  display: flex;
  flex-direction: column;
  padding: 18px 24px 22px;
  gap: 14px;
}

.screen-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--sc-border);
}

.logo {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  background: rgba(47, 208, 187, 0.14);
  color: #2fd0bb;
}

.screen-title {
  font-size: 17px;
  font-weight: 500;
  letter-spacing: 0.6px;
}

.screen-sub {
  font-size: 11px;
  color: var(--sc-muted);
  letter-spacing: 0.8px;
}

.screen-clock {
  font-size: 15px;
  letter-spacing: 0.6px;
  color: rgba(223, 243, 241, 0.86);
}

.live-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  color: #58e0c6;
  padding: 3px 10px;
  border-radius: 999px;
  background: rgba(47, 208, 187, 0.12);
}

.live-pill.is-off {
  color: #ff9a90;
  background: rgba(226, 102, 91, 0.14);
}

.ghost-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid var(--sc-border);
  background: transparent;
  color: var(--sc-muted);
  font-size: 12px;
  cursor: pointer;
}

.ghost-btn:hover {
  color: var(--sc-text);
  border-color: rgba(47, 208, 187, 0.4);
}

.kpi-strip {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
}

.kpi {
  background: var(--sc-panel);
  border: 1px solid var(--sc-border);
  border-radius: 12px;
  padding: 12px 16px;
}

.kpi-label {
  font-size: 11.5px;
  color: var(--sc-muted);
  letter-spacing: 0.5px;
}

.kpi-value {
  margin-top: 4px;
  font-family: var(--font-mono);
  font-size: 26px;
  font-weight: 500;
  letter-spacing: -0.5px;
  color: #eafaf8;
}

.kpi-unit {
  font-size: 12px;
  font-family: var(--font-sans);
  color: var(--sc-muted);
  margin-left: 6px;
}

.screen-body {
  flex: 1;
  display: grid;
  grid-template-columns: 320px minmax(0, 1fr) 340px;
  gap: 12px;
  min-height: 0;
}

.center-stack {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
}

.map-panel {
  flex: 1.4;
  min-height: 0;
}

.map-box {
  flex: 1;
  min-height: 0;
}

.center {
  flex: 1;
  min-height: 0;
}

.map-tabs {
  display: inline-flex;
  padding: 2px;
  gap: 2px;
  border-radius: 7px;
  background: rgba(255, 255, 255, 0.06);
}

.map-tabs button {
  border: none;
  background: transparent;
  color: var(--sc-muted);
  font-size: 11px;
  padding: 2px 9px;
  border-radius: 5px;
  cursor: pointer;
}

.map-tabs button.is-on {
  background: rgba(47, 208, 187, 0.18);
  color: #7ce8d6;
}

.panel {
  background: var(--sc-panel);
  border: 1px solid var(--sc-border);
  border-radius: 14px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.panel-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  font-size: 13px;
  font-weight: 500;
  color: rgba(223, 243, 241, 0.92);
  letter-spacing: 0.4px;
  margin-bottom: 10px;
}

.panel-tip {
  font-size: 11px;
  color: var(--sc-muted);
  font-weight: 400;
}

.center :deep(.echart-host) {
  flex: 1;
}

.chart-fill {
  min-height: 0;
}

.legend-row {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  font-size: 11.5px;
  color: var(--sc-muted);
  padding-top: 8px;
}

.legend-row i {
  display: inline-block;
  width: 12px;
  height: 3px;
  border-radius: 2px;
  margin-right: 6px;
  vertical-align: middle;
}

.rank-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  overflow-y: auto;
}

.rank-list li {
  display: flex;
  align-items: center;
  gap: 10px;
}

.rank-index {
  font-size: 11px;
  color: rgba(47, 208, 187, 0.7);
}

.rank-name {
  font-size: 12.5px;
  color: rgba(223, 243, 241, 0.88);
}

.rank-bar {
  margin-top: 5px;
  height: 4px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.07);
  overflow: hidden;
}

.rank-bar i {
  display: block;
  height: 100%;
  border-radius: 999px;
}

.rank-do {
  font-size: 14px;
  color: #eafaf8;
  width: 42px;
  text-align: right;
}

.fan-on {
  color: #2fd0bb;
  animation: spin 3s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.rank-empty {
  font-size: 12px;
  color: var(--sc-muted);
  padding: 12px 0;
}

.alert-feed {
  margin-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  overflow-y: auto;
}

.feed-item {
  display: flex;
  gap: 10px;
  align-items: flex-start;
}

.feed-level {
  flex: 0 0 auto;
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 6px;
}

.feed-text {
  font-size: 12px;
  color: rgba(223, 243, 241, 0.84);
}

.feed-time {
  font-size: 10.5px;
  color: var(--sc-muted);
}

@media (max-width: 1280px) {
  .screen-body {
    grid-template-columns: 260px minmax(0, 1fr);
  }
  .right {
    display: none;
  }
}

@media (max-width: 900px) {
  .kpi-strip {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .screen-body {
    grid-template-columns: minmax(0, 1fr);
  }
  .ranks {
    display: none;
  }
}
</style>

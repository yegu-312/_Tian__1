<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import dayjs from 'dayjs'
import { storeToRefs } from 'pinia'
import { usePondStore } from '@/stores/pond'
import { useRealtimeStore } from '@/stores/realtime'
import { useUiStore } from '@/stores/ui'
import { historyApi } from '@/api/farm'
import type { HistorySeries } from '@/api/types'
import { buildHistoryOption } from '@/utils/charts'
import { dateTime, download, duration, num } from '@/utils/format'
import EChart from '@/components/base/EChart.vue'
import AppIcon from '@/components/base/AppIcon.vue'

const pondStore = usePondStore()
const realtime = useRealtimeStore()
const ui = useUiStore()
const { data: live } = storeToRefs(realtime)

const ranges = [
  { label: '6 小时', hours: 6 },
  { label: '24 小时', hours: 24 },
  { label: '3 天', hours: 72 },
  { label: '7 天', hours: 168 },
]

const hours = ref(24)
const loading = ref(false)
const exporting = ref(false)
const series = ref<HistorySeries | null>(null)

const chartOption = computed(() => (series.value ? buildHistoryOption(series.value) : {}))

const summaryCards = computed(() => {
  const s = series.value?.summary
  if (!s) return []
  return [
    { label: '平均溶氧', value: num(s.avgDo), unit: 'mg/L' },
    { label: '最低 / 最高', value: `${num(s.minDo)} / ${num(s.maxDo)}`, unit: 'mg/L' },
    { label: '增氧时长', value: duration(s.aeratorMinutes), unit: '' },
    { label: '低氧时长', value: duration(s.lowDoMinutes), unit: '' },
  ]
})

const rows = computed(() => {
  const points = series.value?.points ?? []
  return [...points].reverse().slice(0, 60)
})

function windowOf(range: number) {
  const base = live.value?.pondTime ? dayjs(live.value.pondTime) : dayjs()
  return {
    from: base.subtract(range, 'hour').format('YYYY-MM-DDTHH:mm:ss'),
    to: base.format('YYYY-MM-DDTHH:mm:ss'),
  }
}

async function load() {
  const pondId = pondStore.activeId
  if (!pondId) return
  loading.value = true
  try {
    const { from, to } = windowOf(hours.value)
    series.value = await historyApi.series(pondId, from, to)
  } catch (e) {
    ui.error((e as Error).message)
    series.value = null
  } finally {
    loading.value = false
  }
}

async function exportCsv() {
  const pondId = pondStore.activeId
  if (!pondId) return
  exporting.value = true
  try {
    const { from, to } = windowOf(hours.value)
    const blob = await historyApi.exportCsv(pondId, from, to)
    download(blob, `溶氧记录-${pondId}-${dayjs().format('YYYYMMDD-HHmm')}.csv`)
    ui.success('导出已开始')
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    exporting.value = false
  }
}

watch(hours, load)
watch(() => pondStore.activeId, load)
onMounted(load)
</script>

<template>
  <div class="toolbar" style="margin-bottom: 16px">
    <div class="tabs">
      <button
        v-for="range in ranges"
        :key="range.hours"
        class="tab"
        :class="{ 'is-active': hours === range.hours }"
        @click="hours = range.hours"
      >
        {{ range.label }}
      </button>
    </div>
    <span v-if="series" class="small muted">
      {{ dateTime(series.from) }} → {{ dateTime(series.to) }} · 桶宽
      {{ series.bucketMinutes }} 分钟 · {{ series.sampleCount }} 个采样
    </span>
    <div class="grow" />
    <button class="btn" :disabled="loading" @click="load">
      <AppIcon name="refresh" :size="13" /> 刷新
    </button>
    <button class="btn" :disabled="exporting || !series" @click="exportCsv">
      <AppIcon name="download" :size="13" /> 导出 CSV
    </button>
  </div>

  <div v-if="loading && !series" class="card"><div class="empty">加载中…</div></div>

  <div v-else-if="!series || !series.points.length" class="card">
    <div class="empty">
      <div class="empty-title">这个区间没有采样记录</div>
      <p>历史数据只在仿真运行时每 60 秒落库一次，换个时间窗或让仿真先跑一会儿。</p>
    </div>
  </div>

  <div v-else class="page">
    <div class="grid grid-4">
      <article v-for="card in summaryCards" :key="card.label" class="stat">
        <div class="stat-label">{{ card.label }}</div>
        <div class="stat-value" style="font-size: 20px">
          {{ card.value }}<span v-if="card.unit" class="stat-unit">{{ card.unit }}</span>
        </div>
      </article>
    </div>

    <section class="card">
      <div class="card-head">
        <div class="card-title">溶氧曲线</div>
        <div class="chart-legend">
          <span><i style="background: var(--chart-history)" />溶氧</span>
          <span><i style="background: var(--aerator-band); border: 1px solid var(--border)" />增氧时段</span>
        </div>
      </div>
      <div class="card-body"><EChart :option="chartOption" height="360px" /></div>
    </section>

    <section class="card">
      <div class="card-head"><div class="card-title">最近 60 条采样</div></div>
      <div class="card-body flush">
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>鱼塘时间</th>
                <th>溶氧 mg/L</th>
                <th>水温 ℃</th>
                <th>pH</th>
                <th>氨氮 mg/L</th>
                <th>增氧机</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="p in rows" :key="p.time">
                <td class="num">{{ dateTime(p.time) }}</td>
                <td class="num">{{ num(p.doValue) }}</td>
                <td class="num">{{ num(p.temperature) }}</td>
                <td class="num">{{ num(p.ph) }}</td>
                <td class="num">{{ num(p.ammonia, 3) }}</td>
                <td>
                  <span class="pill" :data-tone="p.aeratorOn ? 'success' : 'muted'">
                    {{ p.aeratorOn ? '运行' : '停机' }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
</style>

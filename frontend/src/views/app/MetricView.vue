<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import dayjs from 'dayjs'
import { storeToRefs } from 'pinia'
import { usePondStore } from '@/stores/pond'
import { useRealtimeStore } from '@/stores/realtime'
import { useUiStore } from '@/stores/ui'
import { historyApi } from '@/api/farm'
import type { HistorySeries } from '@/api/types'
import {
  buildHistogram,
  buildMetricBar,
  buildMetricLine,
  buildScatter,
} from '@/utils/charts'
import { chartColors } from '@/plugins/echarts'
import { dateTime, num } from '@/utils/format'
import EChart from '@/components/base/EChart.vue'

type MetricKey = 'doValue' | 'temperature' | 'ph' | 'ammonia'
type ChartKind = 'line' | 'bar' | 'scatter' | 'histogram'

const pondStore = usePondStore()
const realtime = useRealtimeStore()
const ui = useUiStore()
const { data: live } = storeToRefs(realtime)

const metrics: Array<{ key: MetricKey; name: string; unit: string; color: string; digits: number }> = [
  { key: 'doValue', name: '溶氧', unit: 'mg/L', color: chartColors.history, digits: 2 },
  { key: 'temperature', name: '水温', unit: '℃', color: chartColors.temperature, digits: 2 },
  { key: 'ph', name: 'pH', unit: '', color: chartColors.ph, digits: 2 },
  { key: 'ammonia', name: '氨氮', unit: 'mg/L', color: chartColors.ammonia, digits: 3 },
]

const kinds: Array<{ key: ChartKind; label: string }> = [
  { key: 'line', label: '折线' },
  { key: 'bar', label: '柱状' },
  { key: 'scatter', label: '散点' },
  { key: 'histogram', label: '分布' },
]

const metricKey = ref<MetricKey>('doValue')
const kind = ref<ChartKind>('line')
const days = ref(1)  // 时间范围：1/7/30 天
const loading = ref(false)
const series = ref<HistorySeries | null>(null)

const metric = computed(() => metrics.find((m) => m.key === metricKey.value) ?? metrics[0])
const points = computed(() => series.value?.points ?? [])

const stats = computed(() => {
  const values = points.value.map((p) => Number(p[metricKey.value])).filter(Number.isFinite)
  if (!values.length) return null
  const sum = values.reduce((acc, v) => acc + v, 0)
  const sorted = [...values].sort((a, b) => a - b)
  return {
    avg: sum / values.length,
    min: sorted[0],
    max: sorted[sorted.length - 1],
    p50: sorted[Math.floor(sorted.length / 2)],
    count: values.length,
  }
})

const chartOption = computed(() => {
  if (!points.value.length) return {}
  const { key, name, unit, color } = metric.value
  if (kind.value === 'bar') return buildMetricBar(points.value, key, name, color, unit)
  if (kind.value === 'scatter') return buildScatter(points.value, key, name, unit)
  if (kind.value === 'histogram') return buildHistogram(points.value, key, name, color, unit)
  return buildMetricLine(points.value, key, name, color, unit)
})

const rows = computed(() => [...points.value].reverse().slice(0, 80))

async function load() {
  const pondId = pondStore.activeId
  if (!pondId) return
  loading.value = true
  try {
    const base = live.value?.pondTime ? dayjs(live.value.pondTime) : dayjs()
    series.value = await historyApi.series(
      pondId,
      base.subtract(days.value, 'day').format('YYYY-MM-DDTHH:mm:ss'),
      base.format('YYYY-MM-DDTHH:mm:ss'),
    )
  } catch (e) {
    ui.error((e as Error).message)
    series.value = null
  } finally {
    loading.value = false
  }
}

watch(days, load)
watch(() => pondStore.activeId, load)
onMounted(load)
</script>

<template>
  <div class="toolbar" style="margin-bottom: 16px">
    <div class="tabs">
      <button
        v-for="item in metrics"
        :key="item.key"
        class="tab"
        :class="{ 'is-active': metricKey === item.key }"
        @click="metricKey = item.key"
      >
        {{ item.name }}
      </button>
    </div>

    <div class="tabs">
      <button
        v-for="item in kinds"
        :key="item.key"
        class="tab"
        :class="{ 'is-active': kind === item.key }"
        @click="kind = item.key"
      >
        {{ item.label }}
      </button>
    </div>

    <div class="tabs">
      <button class="tab" :class="{ 'is-active': days === 1 }" @click="days = 1">24 小时</button>
      <button class="tab" :class="{ 'is-active': days === 7 }" @click="days = 7">7 天</button>
      <button class="tab" :class="{ 'is-active': days === 30 }" @click="days = 30">1 个月</button>
    </div>

    <div class="grow" />
    <button class="btn" :disabled="loading" @click="load">刷新</button>
  </div>

  <div v-if="!stats" class="card"><div class="empty">这个区间没有采样数据</div></div>

  <div v-else class="page">
    <div class="grid grid-4">
      <article class="stat">
        <div class="stat-label">平均值</div>
        <div class="stat-value" style="font-size: 20px">
          {{ num(stats.avg, metric.digits) }}<span class="stat-unit">{{ metric.unit }}</span>
        </div>
      </article>
      <article class="stat">
        <div class="stat-label">最低值</div>
        <div class="stat-value" style="font-size: 20px">
          {{ num(stats.min, metric.digits) }}<span class="stat-unit">{{ metric.unit }}</span>
        </div>
      </article>
      <article class="stat">
        <div class="stat-label">最高值</div>
        <div class="stat-value" style="font-size: 20px">
          {{ num(stats.max, metric.digits) }}<span class="stat-unit">{{ metric.unit }}</span>
        </div>
      </article>
      <article class="stat">
        <div class="stat-label">中位数 / 样本</div>
        <div class="stat-value" style="font-size: 20px">
          {{ num(stats.p50, metric.digits) }}<span class="stat-unit">/ {{ stats.count }}</span>
        </div>
      </article>
    </div>

    <section class="card">
      <div class="card-head">
        <div class="card-title">{{ metric.name }} · {{ kinds.find((k) => k.key === kind)?.label }}</div>
        <span v-if="series" class="small muted">
          桶宽 {{ series.bucketMinutes }} 分钟 · {{ series.sampleCount }} 个采样
        </span>
      </div>
      <div class="card-body"><EChart :option="chartOption" height="360px" /></div>
    </section>

    <section class="card">
      <div class="card-head"><div class="card-title">逐段明细（最近 80 条）</div></div>
      <div class="card-body flush">
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>鱼塘时间</th>
                <th class="num">{{ metric.name }} {{ metric.unit }}</th>
                <th>增氧机</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="p in rows" :key="p.time">
                <td class="num">{{ dateTime(p.time) }}</td>
                <td class="num">{{ num(p[metricKey], metric.digits) }}</td>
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

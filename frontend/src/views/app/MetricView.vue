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
import AppIcon from '@/components/base/AppIcon.vue'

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
function onMetricChange(e: Event) {
  metricKey.value = (e.target as HTMLSelectElement).value as MetricKey
}

function onKindChange(e: Event) {
  kind.value = (e.target as HTMLSelectElement).value as ChartKind
}

function onDaysChange(e: Event) {
  days.value = Number((e.target as HTMLSelectElement).value)
}

watch(() => pondStore.activeId, load)
onMounted(load)
</script>

<template>
  <div class="toolbar" style="margin-bottom: 16px">
    <label class="picker">
      <AppIcon name="gauge" :size="14" />
      <select :value="metricKey" aria-label="选择指标" @change="onMetricChange">
        <option v-for="item in metrics" :key="item.key" :value="item.key">{{ item.name }}</option>
      </select>
      <AppIcon class="picker-caret" name="chevron" :size="12" />
    </label>

    <label class="picker">
      <AppIcon name="chart" :size="14" />
      <select :value="kind" aria-label="选择图表类型" @change="onKindChange">
        <option v-for="item in kinds" :key="item.key" :value="item.key">{{ item.label }}</option>
      </select>
      <AppIcon class="picker-caret" name="chevron" :size="12" />
    </label>

    <label class="picker">
      <AppIcon name="clock" :size="14" />
      <select :value="days" aria-label="选择时间范围" @change="onDaysChange">
        <option :value="1">24 小时</option>
        <option :value="7">7 天</option>
        <option :value="30">1 个月</option>
      </select>
      <AppIcon class="picker-caret" name="chevron" :size="12" />
    </label>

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

/* 指标 / 图表类型 / 时间范围：现代下拉选择器 */
.picker {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 10px 0 12px;
  border-radius: var(--radius-md);
  background: linear-gradient(180deg, var(--surface), color-mix(in srgb, var(--surface) 95%, white));
  border: 1px solid var(--border-strong);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05), inset 0 1px 0 rgba(255, 255, 255, 0.5);
  color: var(--ink-2);
  cursor: pointer;
  transition: all 0.2s ease;
  position: relative;
  overflow: hidden;
}

.picker::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.1), transparent 60%);
  pointer-events: none;
}

.picker:hover {
  border-color: var(--primary);
  background: linear-gradient(180deg, var(--surface), color-mix(in srgb, var(--surface) 90%, white));
  box-shadow: 0 2px 6px rgba(var(--primary-rgb, 47, 208, 187), 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.6);
  transform: translateY(-1px);
}

.picker:focus-within {
  border-color: var(--primary);
  box-shadow: 0 0 0 3px rgba(var(--primary-rgb, 47, 208, 187), 0.2), 0 2px 8px rgba(0, 0, 0, 0.1);
  transform: translateY(-1px);
}

.picker:active {
  transform: translateY(0);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08), inset 0 1px 1px rgba(0, 0, 0, 0.05);
}

.picker select {
  appearance: none;
  -webkit-appearance: none;
  -moz-appearance: none;
  border: none;
  background: transparent;
  outline: none;
  font-family: inherit;
  font-size: 13.5px;
  font-weight: 500;
  color: var(--ink);
  cursor: pointer;
  padding-right: 20px;
  min-width: 60px;
  text-overflow: ellipsis;
  white-space: nowrap;
  overflow: hidden;
}

.picker select option {
  background: var(--surface);
  color: var(--ink);
  padding: 8px 12px;
}

.picker select option:checked {
  background: linear-gradient(to right, var(--primary-soft), var(--primary));
  color: white;
}

.picker-caret {
  flex: 0 0 12px;
  color: var(--muted);
  pointer-events: none;
  transition: transform 0.2s;
}

.picker:focus-within .picker-caret {
  color: var(--primary);
  transform: rotate(180deg);
}
</style>

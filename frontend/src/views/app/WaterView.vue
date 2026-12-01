<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { useRealtimeStore } from '@/stores/realtime'
import { usePondStore } from '@/stores/pond'
import { buildTrendOption, toHistoryPoints } from '@/utils/charts'
import { chartColors } from '@/plugins/echarts'
import { clockTime, doLevel, doTone, num } from '@/utils/format'
import EChart from '@/components/base/EChart.vue'
import AppIcon from '@/components/base/AppIcon.vue'
import NoPondState from '@/components/base/NoPondState.vue'

const realtime = useRealtimeStore()
const pondStore = usePondStore()
const { data: live } = storeToRefs(realtime)
const { hasActivePonds } = storeToRefs(pondStore)

const points = computed(() => (live.value ? toHistoryPoints(live.value) : []))

const metrics = computed(() => {
  if (!live.value) return []
  const floor = live.value.thresholds.safetyFloor
  const level = doTone[doLevel(live.value.currentDo, floor)]
  return [
    {
      key: 'doValue' as const,
      name: '溶氧',
      unit: 'mg/L',
      value: num(live.value.currentDo),
      tone: level.tone,
      status: level.text,
      hint: `安全底线 ${num(floor, 1)} mg/L`,
      color: chartColors.history,
      comfort: undefined as [number, number] | undefined,
    },
    {
      key: 'temperature' as const,
      name: '水温',
      unit: '℃',
      value: num(live.value.temperature),
      tone: 'info',
      status: live.value.temperatureStatus.statusDesc,
      hint: `舒适区 ${num(live.value.temperatureStatus.comfortMin, 0)}–${num(
        live.value.temperatureStatus.comfortMax,
        0,
      )}℃`,
      color: chartColors.temperature,
      comfort: [
        live.value.temperatureStatus.comfortMin,
        live.value.temperatureStatus.comfortMax,
      ] as [number, number],
    },
    {
      key: 'ph' as const,
      name: 'pH',
      unit: '',
      value: num(live.value.ph),
      tone: live.value.phStatus.statusCode === 'good' ? 'success' : 'warning',
      status: live.value.phStatus.statusDesc,
      hint: `舒适区 ${num(live.value.phStatus.comfortMin, 1)}–${num(live.value.phStatus.comfortMax, 1)}`,
      color: chartColors.ph,
      comfort: [live.value.phStatus.comfortMin, live.value.phStatus.comfortMax] as [number, number],
    },
    {
      key: 'ammonia' as const,
      name: '氨氮',
      unit: 'mg/L',
      value: num(live.value.ammonia, 3),
      tone: 'violet',
      status: '辅助指标',
      hint: '不参与增氧决策，仅供水质参考',
      color: chartColors.ammonia,
      comfort: undefined,
    },
  ]
})

function option(metric: (typeof metrics.value)[number]) {
  return buildTrendOption(points.value, metric.key, {
    name: metric.name,
    color: metric.color,
    unit: metric.unit || '',
    comfort: metric.comfort,
  })
}
</script>

<template>
  <div v-if="!hasActivePonds" class="page"><NoPondState /></div>

  <div v-else-if="!live" class="card"><div class="empty">等待实时数据…</div></div>

  <div v-else class="fill-h">
    <div class="row between wrap" style="margin-bottom: 14px">
      <div class="row small muted">
        <AppIcon name="clock" :size="13" />
        鱼塘时间 <span class="mono">{{ clockTime(live.pondTime) }}</span>
        <span class="tag mono">{{ points.length }} 个采样点</span>
      </div>
      <span class="pill" data-tone="info">每 3 秒刷新</span>
    </div>

    <div class="grid grid-2">
      <section v-for="metric in metrics" :key="metric.key" class="card">
        <div class="card-head">
          <div class="card-title">{{ metric.name }}</div>
          <span class="pill" :data-tone="metric.tone"><i class="dot" />{{ metric.status }}</span>
        </div>
        <div class="card-body">
          <div class="stat-value" style="font-size: 24px">
            {{ metric.value }}<span v-if="metric.unit" class="stat-unit">{{ metric.unit }}</span>
          </div>
          <p class="small muted" style="margin: 2px 0 8px">{{ metric.hint }}</p>
          <EChart :option="option(metric)" height="180px" />
        </div>
      </section>
    </div>
  </div>
</template>

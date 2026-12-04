<script setup lang="ts">
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useRealtimeStore } from '@/stores/realtime'
import { usePondStore } from '@/stores/pond'
import { useUiStore } from '@/stores/ui'
import { waterApi } from '@/api/farm'
import type { WaterActionVO } from '@/api/types'
import { buildTrendOption } from '@/utils/charts'
import { chartColors } from '@/plugins/echarts'
import { clockTime, doLevel, doTone, num } from '@/utils/format'
import EChart from '@/components/base/EChart.vue'
import AppIcon from '@/components/base/AppIcon.vue'
import NoPondState from '@/components/base/NoPondState.vue'
import { useHourlyHistory } from '@/composables/useHourlyHistory'

const realtime = useRealtimeStore()
const pondStore = usePondStore()
const { data: live } = storeToRefs(realtime)
const { activeId, hasActivePonds } = storeToRefs(pondStore)
const ui = useUiStore()

const { points } = useHourlyHistory(activeId)

/* ---------------- 水质处置：pH / 氨氮 → 换水 ---------------- */
const confirming = ref(false)
const previewing = ref(false)
/** 当前选中的换水比例；null 表示还没选 */
const selectedPercent = ref<number | null>(null)
/** 预览结果（只算不改） */
const preview = ref<WaterActionVO | null>(null)
/** 已执行的结果（确认后展示实际值） */
const done = ref<WaterActionVO | null>(null)

/** 表格数据源：优先显示实际结果，其次是预览 */
const shownResult = computed(() => done.value ?? preview.value)
const resultLabel = computed(() => (done.value ? '换水后' : '预计换后'))

const phValue = computed(() => live.value?.ph ?? 7.5)
const ammoniaValue = computed(() => live.value?.ammonia ?? 0)

/**
 * 处置建议用规则给出（不每次都调大模型）：快、稳、可解释。
 * pH 决定氨的毒性形态，所以两者同时越界时要强调"毒性被放大"。
 */
const advice = computed(() => {
  const ph = phValue.value
  const ammonia = ammoniaValue.value
  const phBad = ph > 8.5 || ph < 6.5
  const ammoniaBad = ammonia > 0.6

  if (phBad && ammoniaBad) {
    return {
      label: '建议换水 20%–30%',
      tone: 'danger' as const,
      reason: `氨氮 ${ammonia.toFixed(3)} 偏高，且 pH ${ph.toFixed(2)} 偏离适宜区（6.5–8.5）。pH 越高氨的毒性形态越强，两者叠加风险更大，建议尽快换水。`,
    }
  }
  if (ammoniaBad) {
    return {
      label: '建议换水 20%',
      tone: 'warning' as const,
      reason: `氨氮 ${ammonia.toFixed(3)} 高于安全值 0.60，通常来自残饵与排泄。建议减料并换水稀释。`,
    }
  }
  if (ph > 8.5) {
    return {
      label: '建议换水 20%',
      tone: 'warning' as const,
      reason: `pH ${ph.toFixed(2)} 偏碱，换水可稀释回水源 7.2 附近。`,
    }
  }
  if (ph < 6.5) {
    return {
      label: '建议换水 20%',
      tone: 'warning' as const,
      reason: `pH ${ph.toFixed(2)} 偏酸，换水可稀释回水源 7.2 附近。`,
    }
  }
  return {
    label: '暂不需要换水',
    tone: 'success' as const,
    reason: 'pH 与氨氮都在适宜区间。换水会同时稀释溶氧与氨氮，需要时再执行即可。',
  }
})

function diff(before: number, after: number, digits = 2) {
  const delta = after - before
  const sign = delta > 0 ? '+' : ''
  return `${sign}${delta.toFixed(digits)}`
}

/** 选中比例：只拉预览，不动水体 */
async function pickPercent(percent: number) {
  const pondId = pondStore.activeId
  if (!pondId) return
  selectedPercent.value = percent
  done.value = null
  previewing.value = true
  try {
    preview.value = await waterApi.preview(pondId, percent)
  } catch (e) {
    preview.value = null
    ui.error((e as Error).message)
  } finally {
    previewing.value = false
  }
}

function cancelPreview() {
  selectedPercent.value = null
  preview.value = null
  done.value = null
}

/** 确认后才真正换水 */
async function confirmExchange() {
  const pondId = pondStore.activeId
  const percent = selectedPercent.value
  if (!pondId || !percent) return
  confirming.value = true
  try {
    done.value = await waterApi.exchange(pondId, percent)
    preview.value = null
    ui.success(`已换水 ${percent}%，pH 与氨氮已稀释`)
    await realtime.refresh(pondId)
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    confirming.value = false
  }
}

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

    <section class="card treat">
      <div class="card-head">
        <div class="card-title">水质处置</div>
        <span class="pill" :data-tone="advice.tone"><i class="dot" />{{ advice.label }}</span>
      </div>
      <div class="card-body">
        <p class="small muted" style="margin: 0 0 10px">{{ advice.reason }}</p>

        <div class="row wrap" style="gap: 8px; align-items: center">
          <button
            v-for="percent in [10, 20, 30]"
            :key="percent"
            class="btn"
            :class="{ 'btn-primary': selectedPercent === percent }"
            :disabled="previewing || confirming"
            @click="pickPercent(percent)"
          >
            换水 {{ percent }}%
          </button>
          <span v-if="previewing" class="small muted">计算中…</span>
          <span v-else-if="!selectedPercent" class="small muted">选择比例后可预览换水效果</span>
        </div>

        <div v-if="shownResult" class="compare">
          <div class="compare-title">
            <template v-if="done">已换水 {{ done.percent }}%，实际结果如下</template>
            <template v-else>换水 {{ shownResult.percent }}% 后预计变化（尚未执行）</template>
          </div>
          <table class="table">
            <thead>
              <tr><th>指标</th><th>换水前</th><th>{{ resultLabel }}</th><th>变化</th></tr>
            </thead>
            <tbody>
              <tr>
                <td>溶氧 mg/L</td>
                <td class="num">{{ num(shownResult.before.doValue) }}</td>
                <td class="num">{{ num(shownResult.after.doValue) }}</td>
                <td class="num">{{ diff(shownResult.before.doValue, shownResult.after.doValue) }}</td>
              </tr>
              <tr>
                <td>pH</td>
                <td class="num">{{ num(shownResult.before.ph) }}</td>
                <td class="num">{{ num(shownResult.after.ph) }}</td>
                <td class="num">{{ diff(shownResult.before.ph, shownResult.after.ph) }}</td>
              </tr>
              <tr>
                <td>氨氮 mg/L</td>
                <td class="num">{{ num(shownResult.before.ammonia, 3) }}</td>
                <td class="num">{{ num(shownResult.after.ammonia, 3) }}</td>
                <td class="num">{{ diff(shownResult.before.ammonia, shownResult.after.ammonia, 3) }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- 确认 / 取消：只有选中比例且拿到预览后才出现 -->
        <div v-if="preview && !done" class="confirm-bar">
          <button class="btn" :disabled="confirming" @click="cancelPreview">取消</button>
          <button class="btn btn-primary" :disabled="confirming" @click="confirmExchange">
            {{ confirming ? '执行中…' : '确认换水' }}
          </button>
        </div>
      </div>
    </section>

    <div class="grid grid-2 water-metrics">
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

<style scoped>
.water-metrics {
  margin-top: 16px;
}
</style>

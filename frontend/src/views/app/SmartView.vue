<script setup lang="ts">
/* ==== 数字孪生与智能调度 ====
 * 上：3D 鱼塘数字孪生（实时数据驱动）
 * 中：电价感知调度 vs 固定阈值策略，未来 24 小时模拟对比
 * 下：溶氧预测精度滚动回测（MAE / RMSE / MAPE，对照朴素预测）
 * 本页只读，不改变增氧机与仿真状态。
 */
import { computed, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useRealtimeStore } from '@/stores/realtime'
import { usePondStore } from '@/stores/pond'
import { smartApi } from '@/api/farm'
import { ApiError } from '@/api/client'
import type { PredictionReport, SmartSchedule } from '@/api/types'
import { num } from '@/utils/format'
import { accuracyOption, savingText, scheduleOption, sensitivityOption } from '@/utils/smartCharts'
import EChart from '@/components/base/EChart.vue'
import PondTwinCard from '@/components/twin/PondTwinCard.vue'

const { data: live } = storeToRefs(useRealtimeStore())
const { activeId, activePond } = storeToRefs(usePondStore())

const plan = ref<SmartSchedule | null>(null)
const report = ref<PredictionReport | null>(null)
const loading = ref(false)
const errorText = ref('')
const scenario = ref<SmartSchedule['scenario']>('current')
const SCENARIOS: { value: SmartSchedule['scenario']; label: string }[] = [
  { value: 'current', label: '当前鱼塘参数' },
  { value: 'summer', label: '夏季高温高密度（推演）' },
]

const scheduleChart = computed(() => (plan.value ? scheduleOption(plan.value) : null))
const sensitivityChart = computed(() => (plan.value?.sensitivity.length ? sensitivityOption(plan.value) : null))
const accuracyChart = computed(() => (report.value?.series.length ? accuracyOption(report.value) : null))

const compareRows = computed(() => {
  const p = plan.value
  if (!p) return []
  const b = p.baseline
  const s = p.smart
  return [
    { label: '预计电费', unit: '元', base: num(b.cost), smart: num(s.cost), better: s.cost <= b.cost },
    { label: '用电量', unit: 'kWh', base: num(b.energyKwh), smart: num(s.energyKwh), better: s.energyKwh <= b.energyKwh },
    { label: '峰电用电', unit: 'kWh', base: num(b.peakKwh), smart: num(s.peakKwh), better: s.peakKwh <= b.peakKwh },
    { label: '谷电用电', unit: 'kWh', base: num(b.valleyKwh), smart: num(s.valleyKwh), better: true },
    { label: '运行时长', unit: '分钟', base: String(b.runMinutes), smart: String(s.runMinutes), better: s.runMinutes <= b.runMinutes },
    { label: '最低溶氧', unit: 'mg/L', base: num(b.minDo), smart: num(s.minDo), better: s.minDo >= p.safetyFloor },
    { label: '低于安全底线', unit: '分钟', base: String(b.minutesBelowFloor), smart: String(s.minutesBelowFloor), better: s.minutesBelowFloor === 0 },
    { label: '启停次数', unit: '次', base: String(b.switches), smart: String(s.switches), better: s.switches <= b.switches },
  ]
})

async function load(pondId: number) {
  loading.value = true
  errorText.value = ''
  try {
    const [nextPlan, nextReport] = await Promise.all([smartApi.schedule(pondId, scenario.value), smartApi.accuracy(pondId)])
    plan.value = nextPlan
    report.value = nextReport
  } catch (e) {
    plan.value = null
    report.value = null
    errorText.value = e instanceof ApiError ? e.message : '智能调度计算失败'
  } finally {
    loading.value = false
  }
}

function reload() {
  if (activeId.value != null) void load(activeId.value)
}

watch(activeId, (id) => id != null && void load(id), { immediate: true })
watch(scenario, reload)
</script>

<template>
  <div class="smart">
    <PondTwinCard v-if="live" :live="live" :pond-name="activePond?.pondName" />
    <div v-else class="glass-card placeholder">正在连接鱼塘实时数据…</div>

    <section class="glass-card panel">
      <header class="panel-head">
        <div>
          <h3>电价感知智能调度</h3>
          <p>
            从当前鱼塘时刻起模拟未来 24 小时：在「溶氧不低于安全底线 + 0.5」的约束下，谷电提前增氧、峰电尽量停机，
            并与当前固定阈值策略对比。
          </p>
        </div>
        <div class="actions">
          <div class="seg" role="group" aria-label="模拟情景">
            <button
              v-for="s in SCENARIOS"
              :key="s.value"
              type="button"
              :class="{ active: scenario === s.value }"
              :disabled="loading"
              @click="scenario = s.value"
            >
              {{ s.label }}
            </button>
          </div>
          <button type="button" class="btn" :disabled="loading" @click="reload">
            {{ loading ? '计算中…' : '重新计算' }}
          </button>
        </div>
      </header>

      <div v-if="plan?.scenario === 'summer'" class="tip warn">
        情景推演（非实测）：以当前溶氧与电价为起点，把水温抬到不低于 28℃、耗氧系数放大 {{ plan.consumeFactor }} 倍，
        模拟夏季高温、高放养密度的鱼塘；鱼塘配置与实时仿真不受影响。
      </div>

      <div v-if="plan?.fallback" class="tip">
        本次推演中电价感知方案不占优（错峰收益不足以抵消额外开机），规划器已采用固定阈值方案，保证不劣于现有策略。
      </div>

      <div v-if="errorText" class="tip danger">{{ errorText }}</div>

      <template v-if="plan">
        <div class="hero">
          <div class="hero-main" :class="plan.savingRatio >= 0 ? 'good' : 'bad'">
            <span class="hero-label">相比固定阈值策略</span>
            <strong>{{ savingText(plan.savingRatio) }}</strong>
            <small>
              ¥{{ num(plan.baseline.cost) }} → ¥{{ num(plan.smart.cost) }} · 功率 {{ num(plan.powerKw) }} kW ×
              {{ plan.gear }} 档
            </small>
          </div>
          <table class="compare">
            <thead>
              <tr><th>指标</th><th>固定阈值</th><th>电价感知</th></tr>
            </thead>
            <tbody>
              <tr v-for="row in compareRows" :key="row.label">
                <td>{{ row.label }}<em>{{ row.unit }}</em></td>
                <td>{{ row.base }}</td>
                <td :class="row.better ? 'good' : 'bad'">{{ row.smart }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <EChart v-if="scheduleChart" :option="scheduleChart" height="380px" :not-merge="true" />
        <p class="note">
          背景红色为峰电、绿色为谷电；下方色块为两种策略的增氧机开机时段。模拟使用与仿真引擎相同的物理模型，不含随机扰动。
        </p>
        <template v-if="sensitivityChart">
          <h4 class="sub-title">负荷敏感性：调度收益在什么条件下最大</h4>
          <EChart :option="sensitivityChart" height="260px" :not-merge="true" />
          <p class="note">
            同一起点与电价下，把耗氧系数放大不同倍数重新模拟。负荷很低时本来就少开机，负荷过高时增氧机只能常开，
            中等负荷时错峰空间最大。绿色柱表示两种策略都未跌破安全底线，红色柱表示至少一种策略跌破。
          </p>
        </template>
      </template>
    </section>

    <section class="glass-card panel">
      <header class="panel-head">
        <div>
          <h3>溶氧预测精度评估</h3>
          <p>
            滚动回测：在历史曲线上每隔 5 个采样取一个起点，只用起点溶氧与实际开关记录外推，与之后的实测值对比。
            「朴素预测」假设溶氧保持不变，作为对照。
          </p>
        </div>
      </header>

      <template v-if="report">
        <div v-if="!report.scores.some((s) => s.samples > 0)" class="tip">
          历史采样还不够长，暂时无法回测。让鱼塘多运行一段时间后再来看。
        </div>
        <div v-else class="scores">
          <div v-for="s in report.scores" :key="s.horizonMinutes" class="score">
            <span class="score-h">提前 {{ s.horizonMinutes }} 分钟</span>
            <strong>{{ num(s.mae, 3) }}<small>mg/L MAE</small></strong>
            <dl>
              <div><dt>RMSE</dt><dd>{{ num(s.rmse, 3) }}</dd></div>
              <div><dt>MAPE</dt><dd>{{ num(s.mape, 1) }}%</dd></div>
              <div><dt>朴素预测 MAE</dt><dd>{{ num(s.persistenceMae, 3) }}</dd></div>
              <div><dt>样本数</dt><dd>{{ s.samples }}</dd></div>
            </dl>
            <span v-if="s.samples" class="gain" :class="s.mae < s.persistenceMae ? 'good' : 'bad'">
              {{ s.mae < s.persistenceMae ? '优于' : '不如' }}朴素预测
              {{ s.persistenceMae > 0 ? Math.abs((1 - s.mae / s.persistenceMae) * 100).toFixed(0) : 0 }}%
            </span>
          </div>
        </div>
        <EChart v-if="accuracyChart" :option="accuracyChart" height="300px" :not-merge="true" />
      </template>
    </section>
  </div>
</template>

<style scoped>
.smart {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.placeholder {
  padding: 32px;
  text-align: center;
  color: var(--ink-2);
}

.panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px 20px 20px;
}

.panel-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}

.panel-head h3 {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  color: var(--ink);
}

.panel-head p {
  margin: 6px 0 0;
  max-width: 820px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--muted);
}

.btn {
  flex: none;
  padding: 8px 16px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: var(--primary);
  font-weight: 600;
  cursor: pointer;
}

.btn:disabled {
  cursor: wait;
  opacity: 0.6;
}

.tip {
  padding: 12px 14px;
  border-radius: var(--radius-sm);
  background: var(--info-soft);
  color: var(--ink-2);
  font-size: 13px;
}

.tip.warn {
  background: var(--warning-soft);
  color: var(--ink-2);
}

.actions {
  display: flex;
  flex: none;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
}

.seg {
  display: inline-flex;
  padding: 3px;
  border-radius: var(--radius-sm);
  background: var(--surface-2);
}

.seg button {
  padding: 6px 12px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--ink-2);
  font-size: 13px;
  cursor: pointer;
}

.seg button.active {
  background: var(--surface);
  color: var(--primary);
  font-weight: 600;
  box-shadow: var(--shadow-sm);
}

.tip.danger {
  background: var(--danger-soft);
  color: var(--danger);
}

.hero {
  display: grid;
  grid-template-columns: minmax(220px, 0.8fr) minmax(0, 2fr);
  gap: 16px;
  align-items: stretch;
}

.hero-main {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 6px;
  padding: 18px;
  border-radius: var(--radius-md);
  background: var(--success-soft);
}

.hero-main.bad {
  background: var(--warning-soft);
}

.hero-label {
  font-size: 13px;
  color: var(--ink-2);
}

.hero-main strong {
  font-size: 34px;
  font-weight: 800;
  color: var(--success);
  font-variant-numeric: tabular-nums;
}

.hero-main.bad strong {
  color: var(--warning);
}

.hero-main small {
  font-size: 12.5px;
  color: var(--muted);
}

.compare {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.compare th,
.compare td {
  padding: 6px 10px;
  border-bottom: 1px solid var(--border-strong);
  text-align: right;
  color: var(--ink);
}

.compare th:first-child,
.compare td:first-child {
  text-align: left;
}

.compare th {
  font-weight: 600;
  color: var(--ink-2);
}

.compare em {
  margin-left: 4px;
  font-style: normal;
  font-size: 11.5px;
  color: var(--muted);
}

.good {
  color: var(--success);
  font-weight: 700;
}

.bad {
  color: var(--warning);
  font-weight: 700;
}

.sub-title {
  margin: 6px 0 0;
  font-size: 14px;
  font-weight: 700;
  color: var(--ink);
}

.note {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}

.scores {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.score {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px 16px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-md);
  background: var(--surface);
}

.score-h {
  font-size: 13px;
  color: var(--ink-2);
}

.score strong {
  font-size: 26px;
  font-weight: 800;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}

.score strong small {
  margin-left: 6px;
  font-size: 12px;
  font-weight: 500;
  color: var(--muted);
}

.score dl {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px 12px;
  margin: 0;
  font-size: 12.5px;
}

.score dl div {
  display: flex;
  justify-content: space-between;
}

.score dt {
  color: var(--muted);
}

.score dd {
  margin: 0;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}

.gain {
  font-size: 12.5px;
}

@media (max-width: 1180px) {
  .hero,
  .scores {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>

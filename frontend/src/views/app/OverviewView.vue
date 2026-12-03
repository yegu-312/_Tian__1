<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useRealtimeStore } from '@/stores/realtime'
import { usePondStore } from '@/stores/pond'
import { useUiStore } from '@/stores/ui'
import { aeratorApi, clockApi, electricityApi } from '@/api/farm'
import type { Alert, DetectionBox, ElectricityCost, IntrusionResult } from '@/api/types'
import { alertApi } from '@/api/farm'
import { visionApi } from '@/api/vision'
import { buildDoOption } from '@/utils/charts'
import { alertTone, clockTime, dateTime, doLevel, doTone, money, num } from '@/utils/format'
import EChart from '@/components/base/EChart.vue'
import AppIcon from '@/components/base/AppIcon.vue'
import NoPondState from '@/components/base/NoPondState.vue'

const realtime = useRealtimeStore()
const pondStore = usePondStore()
const ui = useUiStore()
const { data: live } = storeToRefs(realtime)
const { activePond, hasActivePonds } = storeToRefs(pondStore)

const showPrediction = ref(true)
const busy = ref(false)
const alerts = ref<Alert[]>([])
const cost = ref<ElectricityCost | null>(null)

const visionInput = ref<HTMLInputElement | null>(null)
const visionPreview = ref('')
const visionResult = ref<IntrusionResult | null>(null)
const visionLoading = ref(false)
const visionError = ref('')
let visionObjectUrl = ''

const chartOption = computed(() =>
  live.value ? buildDoOption(live.value, { showPrediction: showPrediction.value }) : {},
)

const doState = computed(() => {
  const floor = live.value?.thresholds.safetyFloor ?? 3
  const level = doLevel(live.value?.currentDo, floor)
  return doTone[level]
})

const thresholds = computed(() => live.value?.thresholds ?? { safetyFloor: 3, onThreshold: 4, offThreshold: 6 })
const tempStatus = computed(() => live.value?.temperatureStatus)
const phStatus = computed(() => live.value?.phStatus)

const aeratorText = computed(() => (live.value?.aeratorOn ? '运行中' : '已停机'))
const aeratorTone = computed(() => (live.value?.aeratorOn ? 'success' : 'muted'))
const speed = computed(() => live.value?.speed ?? 1)

async function loadSide() {
  try {
    const [alertPage, costData] = await Promise.all([
      alertApi.list({ size: 5 }),
      electricityApi.cost(pondStore.activeId ?? undefined),
    ])
    alerts.value = alertPage.records
    cost.value = costData
  } catch {
    /* 侧栏信息失败不影响主图 */
  }
}

async function toggleAerator() {
  if (!live.value) return
  busy.value = true
  try {
    await aeratorApi.manual(!live.value.aeratorOn, pondStore.activeId ?? undefined)
    await realtime.refresh(pondStore.activeId)
    ui.success(live.value.aeratorOn ? '增氧机已启动' : '增氧机已停机')
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    busy.value = false
  }
}


async function setSpeed(value: number) {
  try {
    await clockApi.speed(value, pondStore.activeId ?? undefined)
    await realtime.refresh(pondStore.activeId)
  } catch (e) {
    ui.error((e as Error).message)
  }
}

function pickVisionFile() {
  visionInput.value?.click()
}

async function onVisionFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return

  if (visionObjectUrl) URL.revokeObjectURL(visionObjectUrl)
  visionObjectUrl = URL.createObjectURL(file)
  visionPreview.value = visionObjectUrl
  visionResult.value = null
  visionError.value = ''
  visionLoading.value = true
  try {
    visionResult.value = await visionApi.detect(file, pondStore.activeId ?? undefined)
  } catch (e) {
    visionError.value = (e as Error).message
  } finally {
    visionLoading.value = false
    input.value = ''
  }
}

function boxStyle(box: DetectionBox) {
  const result = visionResult.value
  if (!result) return {}
  return {
    left: `${(box.x / result.imageWidth) * 100}%`,
    top: `${(box.y / result.imageHeight) * 100}%`,
    width: `${(box.width / result.imageWidth) * 100}%`,
    height: `${(box.height / result.imageHeight) * 100}%`,
  }
}

function confidenceText(value: number) {
  return `${Math.round(value * 100)}%`
}

onBeforeUnmount(() => {
  if (visionObjectUrl) URL.revokeObjectURL(visionObjectUrl)
})

onMounted(loadSide)
</script>

<template>
  <div v-if="!hasActivePonds" class="page">
    <NoPondState />
  </div>

  <div v-else-if="!live" class="card">
    <div class="empty">
      <div class="empty-title">正在连接鱼塘</div>
      <p>数据服务每 3 秒回传一次数据，请稍候…</p>
    </div>
  </div>

  <div v-else class="page">
    <div class="grid grid-4">
      <article class="stat">
        <div class="stat-label"><AppIcon name="droplet" :size="13" /> 溶氧</div>
        <div class="stat-value">
          {{ num(live.currentDo) }}<span class="stat-unit">mg/L</span>
        </div>
        <div class="stat-hint">
          <span class="pill" :data-tone="doState.tone"><i class="dot" />{{ doState.text }}</span>
          <span class="mono small">底线 {{ num(thresholds.safetyFloor, 1) }}</span>
        </div>
      </article>

      <article class="stat">
        <div class="stat-label"><AppIcon name="waves" :size="13" /> 水温</div>
        <div class="stat-value">{{ num(live.temperature) }}<span class="stat-unit">℃</span></div>
        <div class="stat-hint">
          <span class="pill" data-tone="info">{{ tempStatus?.statusDesc ?? '—' }}</span>
          <span class="mono small">
            {{ num(tempStatus?.comfortMin, 0) }}–{{ num(tempStatus?.comfortMax, 0) }}℃
          </span>
        </div>
      </article>

      <article class="stat">
        <div class="stat-label"><AppIcon name="sliders" :size="13" /> pH</div>
        <div class="stat-value">{{ num(live.ph) }}</div>
        <div class="stat-hint">
          <span class="pill" :data-tone="phStatus?.statusCode === 'good' ? 'success' : 'warning'">
            {{ phStatus?.statusDesc ?? '—' }}
          </span>
          <span class="mono small">
            {{ num(phStatus?.comfortMin, 1) }}–{{ num(phStatus?.comfortMax, 1) }}
          </span>
        </div>
      </article>

      <article class="stat">
        <div class="stat-label"><AppIcon name="bolt" :size="13" /> 氨氮</div>
        <div class="stat-value">{{ num(live.ammonia, 3) }}<span class="stat-unit">mg/L</span></div>
        <div class="stat-hint">
          <span class="mono small">鱼塘时间 {{ clockTime(live.pondTime) }}</span>
        </div>
      </article>
    </div>

    <div class="split">
      <section class="card">
        <div class="card-head">
          <div class="card-title">
            溶氧趋势
            <span class="tag mono">{{ live.history.length }} 点</span>
          </div>
          <div class="toolbar">
            <button
              class="btn btn-ghost btn-sm"
              :class="{ 'is-on': showPrediction }"
              @click="showPrediction = !showPrediction"
            >
              <AppIcon name="chart" :size="13" /> 预测
            </button>
            <div class="chart-legend">
              <span><i style="background: var(--chart-history)" />实测</span>
              <span v-if="showPrediction"><i style="background: var(--chart-prediction)" />预测</span>
              <span><i style="background: var(--aerator-band); border: 1px solid var(--border)" />增氧时段</span>
            </div>
          </div>
        </div>
        <div class="card-body">
          <EChart :option="chartOption" height="340px" />
          <p class="small muted" style="margin-top: 6px">{{ live.predictionNote }}</p>
        </div>
      </section>

      <div class="side">
        <section class="card">
          <div class="card-head">
            <div class="card-title">增氧机</div>
            <span class="pill" :data-tone="aeratorTone"><i class="dot" />{{ aeratorText }}</span>
          </div>
          <div class="card-body">
            <div class="kv">
              <span>开机阈值</span><b class="mono">{{ num(thresholds.onThreshold, 1) }} mg/L</b>
            </div>
            <div class="kv">
              <span>停机阈值</span><b class="mono">{{ num(thresholds.offThreshold, 1) }} mg/L</b>
            </div>
            <div class="kv">
              <span>安全底线</span><b class="mono">{{ num(thresholds.safetyFloor, 1) }} mg/L</b>
            </div>
            <div class="divider" style="margin: 12px 0" />
            <div class="row" style="gap: 8px">
              <button class="btn grow" :disabled="busy" @click="toggleAerator">
                <AppIcon :name="live.aeratorOn ? 'pause' : 'play'" :size="13" />
                {{ live.aeratorOn ? '手动停机' : '手动增氧' }}
              </button>
            </div>
            <div class="row" style="margin-top: 10px; gap: 6px">
              <span class="small muted">增氧档位</span>
              <button
                v-for="s in [1, 2, 3, 4]"
                :key="s"
                class="btn btn-sm"
                :class="{ 'btn-primary': speed === s }"
                :title="`${s} 档`"
                @click="setSpeed(s)"
              >
                {{ s }} 档
              </button>
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-head">
            <div class="card-title">今日电费</div>
            <span class="pill" data-tone="info">{{ cost?.currentPeriodDesc ?? '—' }}</span>
          </div>
          <div class="card-body">
            <div class="stat-value" style="font-size: 22px">{{ money(cost?.today.cost) }}</div>
            <div class="kv" style="margin-top: 10px">
              <span>用电量</span><b class="mono">{{ num(cost?.today.energyKwh) }} kWh</b>
            </div>
            <div class="kv">
              <span>运行时长</span><b class="mono">{{ Math.round((cost?.today.runtimeMinutes ?? 0) / 60) }} h</b>
            </div>
            <div class="kv">
              <span>当前电价</span><b class="mono">{{ num(cost?.currentPrice, 3) }} 元</b>
            </div>
          </div>
        </section>
      </div>
    </div>

    <section class="card vision-card">
      <div class="card-head">
        <div class="card-title">
          <AppIcon name="camera" :size="15" /> 智能入侵识别
          <span class="tag">YOLOv8n</span>
        </div>
        <div class="toolbar">
          <span class="small muted">人员检测 · 自动标框</span>
          <button class="btn btn-primary btn-sm" :disabled="visionLoading" @click="pickVisionFile">
            <AppIcon name="camera" :size="13" />
            {{ visionLoading ? '识别中…' : '选择抓拍' }}
          </button>
        </div>
      </div>
      <div class="card-body">
        <div class="vision-grid">
          <div class="vision-stage">
            <img v-if="visionPreview" :src="visionPreview" alt="鱼塘抓拍" />
            <template v-if="visionResult">
              <div
                v-for="(box, index) in visionResult.detections"
                :key="index"
                class="vision-box"
                :style="boxStyle(box)"
              >
                <span>{{ box.label }} {{ confidenceText(box.confidence) }}</span>
              </div>
            </template>
            <div v-if="!visionPreview" class="vision-empty">
              <AppIcon name="camera" :size="28" />
              <strong>等待抓拍</strong>
              <span>上传鱼塘周边的抓拍图，识别人员闯入</span>
            </div>
            <div v-if="visionLoading" class="vision-loading">
              <span class="spinner" /> 正在分析画面…
            </div>
          </div>

          <div class="vision-side">
            <div class="vision-status">
              <span
                class="pill"
                :data-tone="visionResult ? (visionResult.intrusion ? 'danger' : 'success') : 'muted'"
              >
                <i class="dot" />
                {{ visionResult ? (visionResult.intrusion ? '检测到人员' : '未发现人员') : '等待抓拍' }}
              </span>
              <p v-if="visionResult">
                本次识别到 <b>{{ visionResult.personCount }}</b> 人，推理耗时
                <b class="mono">{{ visionResult.elapsedMs }} ms</b>。
              </p>
              <p v-else>选择一张鱼塘周边抓拍图，模型会识别人员并标出位置。</p>
            </div>

            <div v-if="visionResult" class="vision-metrics">
              <div><span>识别模型</span><b>{{ visionResult.model }}</b></div>
              <div><span>检测人数</span><b>{{ visionResult.personCount }} 人</b></div>
              <div><span>推理耗时</span><b class="mono">{{ visionResult.elapsedMs }} ms</b></div>
            </div>

            <p v-if="visionError" class="vision-error">{{ visionError }}</p>
            <p class="small muted">
              基于 YOLOv8n 预训练模型，仅对人员目标进行识别；发现人员时会在画面中标记位置。
            </p>
            <button class="btn" style="align-self: flex-start" @click="pickVisionFile">
              {{ visionResult ? '重新识别' : '上传抓拍图' }}
            </button>
          </div>
        </div>
      </div>
      <input
        ref="visionInput"
        type="file"
        accept="image/*"
        capture="environment"
        style="display: none"
        @change="onVisionFile"
      />
    </section>

    <div class="split-2">
      <section class="card">
        <div class="card-head">
          <div class="card-title">最近告警</div>
          <router-link to="/alerts" class="btn btn-ghost btn-sm">全部</router-link>
        </div>
        <div class="card-body flush">
          <div v-if="!alerts.length" class="empty">当前没有告警</div>
          <ul v-else class="alert-list">
            <li v-for="alert in alerts" :key="alert.id">
              <span class="pill" :data-tone="alertTone(alert.level)">
                {{ alert.levelDesc }}
              </span>
              <div class="grow">
                <div class="truncate">{{ alert.message }}</div>
                <div class="small muted mono">{{ dateTime(alert.pondTime) }}</div>
              </div>
              <span class="tag">{{ alert.statusDesc }}</span>
            </li>
          </ul>
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <div class="card-title">塘口信息</div>
          <span class="tag">{{ activePond?.lifecycleDesc ?? '—' }}</span>
        </div>
        <div class="card-body">
          <div class="kv"><span>位置</span><b>{{ activePond?.addressRegion || '未填写' }}</b></div>
          <div class="kv"><span>面积</span><b class="mono">{{ activePond?.areaMu ?? '—' }} 亩</b></div>
          <div class="kv"><span>水深</span><b class="mono">{{ activePond?.avgDepth ?? '—' }} m</b></div>
          <div class="kv"><span>品种</span><b>{{ activePond?.species || '未填写' }}</b></div>
          <div class="kv"><span>模式</span><b>{{ activePond?.cultureMode || '未填写' }}</b></div>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.split {
  display: grid;
  grid-template-columns: minmax(0, 2.1fr) minmax(0, 1fr);
  gap: 16px;
}

.vision-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(240px, 0.75fr);
  gap: 18px;
  align-items: center;
}

.vision-stage {
  position: relative;
  width: fit-content;
  max-width: 100%;
  min-height: 290px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border-radius: 12px;
  border: 1px solid var(--border);
  background:
    linear-gradient(135deg, rgba(9, 66, 78, 0.92), rgba(9, 44, 58, 0.98)),
    repeating-linear-gradient(0deg, transparent 0 23px, rgba(126, 240, 200, 0.06) 23px 24px);
}

.vision-stage > img {
  display: block;
  max-width: 100%;
  max-height: 460px;
  width: auto;
  height: auto;
}

.vision-box {
  position: absolute;
  border: 2px solid #ff625c;
  border-radius: 3px;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.35), 0 0 14px rgba(255, 98, 92, 0.45);
  pointer-events: none;
}

.vision-box span {
  position: absolute;
  left: -2px;
  top: -22px;
  padding: 2px 6px;
  border-radius: 3px 3px 0 0;
  background: #ff625c;
  color: #fff;
  font-size: 11px;
  line-height: 16px;
  white-space: nowrap;
}

.vision-empty {
  min-width: 360px;
  min-height: 290px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: rgba(191, 233, 235, 0.62);
  text-align: center;
}

.vision-empty strong {
  color: #e3fbf7;
  font-size: 15px;
  font-weight: 600;
}

.vision-empty span {
  font-size: 12px;
}

.vision-loading {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: #e3fbf7;
  font-size: 13px;
  background: rgba(4, 26, 36, 0.58);
  backdrop-filter: blur(1px);
}

.vision-side {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.vision-status {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.vision-status p {
  margin: 0;
  color: var(--ink-2);
  font-size: 13px;
  line-height: 1.65;
}

.vision-metrics {
  display: grid;
  gap: 7px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--surface-2);
  border: 1px solid var(--border);
}

.vision-metrics div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
}

.vision-metrics span {
  color: var(--muted);
}

.vision-metrics b {
  color: var(--ink);
  font-weight: 550;
}

.vision-error {
  margin: 0;
  padding: 8px 10px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--danger) 9%, transparent);
  color: var(--danger);
  font-size: 12px;
}

@media (max-width: 1080px) {
  .vision-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

.split-2 {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
  gap: 16px;
}

.side {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.kv {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 4px 0;
  font-size: 13px;
}

.kv span {
  color: var(--muted);
}

.kv b {
  font-weight: 500;
}

.btn.is-on {
  color: var(--primary-strong);
  background: var(--primary-soft);
  border-color: var(--primary-soft);
}

.alert-list li {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 20px;
  border-bottom: 1px solid var(--border);
  font-size: 13px;
}

.alert-list li:last-child {
  border-bottom: none;
}

@media (max-width: 1080px) {
  .split,
  .split-2 {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>

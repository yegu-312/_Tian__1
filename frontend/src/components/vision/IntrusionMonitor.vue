<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { visionApi } from '@/api/vision'
import type { DetectionBox, VisionStreamStatus } from '@/api/types'
import AppIcon from '@/components/base/AppIcon.vue'

const props = defineProps<{ pondId?: number }>()

const source = ref('')
const waterPercent = ref(35)
const status = ref<VisionStreamStatus | null>(null)
const loading = ref(false)
const error = ref('')
const fileInput = ref<HTMLInputElement | null>(null)

let timer: number | null = null
let polling = false

const running = computed(() => status.value?.running ?? false)
const stateTone = computed(() => {
  if (!status.value) return 'muted'
  if (status.value.drowningRisk) return 'danger'
  if (status.value.intruderCount > 0) return 'danger'
  return status.value.running ? 'success' : 'muted'
})
const stateText = computed(() => {
  if (!status.value) return '未启动'
  if (status.value.drowningRisk) return '溺水风险'
  if (status.value.intruderCount > 0) return '发现非工作人员'
  return status.value.running ? '区域正常' : '已停止'
})

function boxStyle(box: DetectionBox) {
  const data = status.value
  if (!data) return {}
  return {
    left: `${(box.x / data.imageWidth) * 100}%`,
    top: `${(box.y / data.imageHeight) * 100}%`,
    width: `${(box.width / data.imageWidth) * 100}%`,
    height: `${(box.height / data.imageHeight) * 100}%`,
  }
}

function confidenceText(value: number) {
  return `${Math.round(value * 100)}%`
}

function clearTimer() {
  if (timer !== null) {
    window.clearInterval(timer)
    timer = null
  }
}

function startPolling() {
  clearTimer()
  timer = window.setInterval(poll, 1200)
}

async function poll() {
  if (polling || !props.pondId) return
  polling = true
  try {
    const next = await visionApi.streamStatus(props.pondId)
    status.value = next
    if (!next.running) clearTimer()
  } catch (e) {
    error.value = (e as Error).message
    clearTimer()
  } finally {
    polling = false
  }
}

async function start() {
  if (!props.pondId) {
    error.value = '请先选择鱼塘'
    return
  }
  if (!source.value.trim()) {
    error.value = '请填写 RTSP / HTTP / HLS 视频地址，或选择本地视频'
    return
  }
  loading.value = true
  error.value = ''
  try {
    status.value = await visionApi.startStream(props.pondId, source.value.trim(), waterPercent.value)
    startPolling()
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}

function pickFile() {
  fileInput.value?.click()
}

async function startFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file || !props.pondId) return
  loading.value = true
  error.value = ''
  try {
    status.value = await visionApi.startStreamFile(props.pondId, file, waterPercent.value)
    startPolling()
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
    input.value = ''
  }
}

async function stop() {
  clearTimer()
  if (!props.pondId) return
  try {
    await visionApi.stopStream(props.pondId)
    if (status.value) {
      status.value = { ...status.value, running: false, message: '视频流已停止' }
    }
  } catch (e) {
    error.value = (e as Error).message
  }
}

watch(() => props.pondId, async (_next, previous) => {
  clearTimer()
  if (previous && status.value?.running) {
    await visionApi.stopStream(previous).catch(() => undefined)
  }
  status.value = null
  error.value = ''
})

onBeforeUnmount(() => {
  clearTimer()
  if (props.pondId && status.value?.running) {
    void visionApi.stopStream(props.pondId).catch(() => undefined)
  }
})
</script>

<template>
  <section class="card vision-card">
    <div class="card-head">
      <div class="card-title">
        <AppIcon name="camera" :size="15" /> 智能入侵识别
        <span class="tag">YOLOv8n</span>
      </div>
      <span class="pill" :data-tone="stateTone"><i class="dot" />{{ stateText }}</span>
    </div>

    <div class="card-body">
      <div class="vision-grid">
        <div class="vision-stage">
          <img v-if="status?.image" :src="status.image" alt="视频监控画面" />
          <div
            v-if="status?.image"
            class="water-line"
            :style="{ top: `${(1 - waterPercent / 100) * 100}%` }"
          >
            <span>水域范围</span>
          </div>
          <template v-if="status">
            <div
              v-for="(box, index) in status.detections"
              :key="index"
              class="vision-box"
              :class="{ 'is-staff': box.staff }"
              :style="boxStyle(box)"
            >
              <span>{{ box.staff ? '工作人员' : '非工作人员' }} {{ confidenceText(box.confidence) }}</span>
            </div>
          </template>
          <div v-if="!status?.image" class="vision-empty">
            <AppIcon name="camera" :size="28" />
            <strong>等待视频流</strong>
            <span>填写摄像头地址或选择本地视频，开始实时识别</span>
          </div>
          <div v-if="loading" class="vision-loading">
            <span class="spinner" /> 正在连接视频流…
          </div>
        </div>

        <aside class="vision-side">
          <div class="stream-control">
            <input
              v-model="source"
              class="input"
              placeholder="rtsp://… 或 http(s)://…mp4"
              @keyup.enter="start"
            />
            <div class="stream-actions">
              <button class="btn btn-primary btn-sm" :disabled="loading || !pondId" @click="start">
                <AppIcon name="play" :size="13" /> 开始监控
              </button>
              <button class="btn btn-sm" :disabled="loading" @click="pickFile">
                <AppIcon name="camera" :size="13" /> 本地视频
              </button>
              <button v-if="running" class="btn btn-danger btn-sm" @click="stop">停止</button>
            </div>
          </div>

          <div class="water-control">
            <div class="row between">
              <span class="small muted">水域范围（画面下部）</span>
              <b class="mono small">{{ waterPercent }}%</b>
            </div>
            <input v-model.number="waterPercent" type="range" min="20" max="70" step="5" />
          </div>

          <div v-if="status" class="vision-status">
            <span class="pill" :data-tone="stateTone"><i class="dot" />{{ status.message }}</span>
            <div v-if="status.drowningRisk || status.intruderCount > 0" class="alert-banner">
              <AppIcon name="bell" :size="15" />
              <span v-if="status.drowningRisk">水域内人员持续停留，已触发溺水风险告警。</span>
              <span v-else>检测到 {{ status.intruderCount }} 名非工作人员进入监控区域，已触发告警。</span>
            </div>
            <div class="vision-metrics">
              <div><span>画面人数</span><b>{{ status.personCount }} 人</b></div>
              <div><span>工作人员</span><b>{{ status.staffCount }} 人</b></div>
              <div><span>非工作人员</span><b>{{ status.intruderCount }} 人</b></div>
              <div><span>识别模型</span><b>{{ status.model }}</b></div>
              <div><span>单帧耗时</span><b class="mono">{{ status.elapsedMs }} ms</b></div>
            </div>
          </div>

          <p v-if="error" class="vision-error">{{ error }}</p>
          <p class="small muted">
            支持 RTSP / HTTP / HLS 视频流，按 1 fps 抽帧分析。工作人员按高可视工作服识别；水域内人员连续停留 4 秒触发溺水风险。
          </p>
        </aside>
      </div>
    </div>

    <input ref="fileInput" type="file" accept="video/*" style="display: none" @change="startFile" />
  </section>
</template>

<style scoped>
.vision-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(260px, 0.75fr);
  gap: 18px;
  align-items: start;
}

.vision-stage {
  position: relative;
  width: fit-content;
  max-width: 100%;
  min-height: 300px;
  min-width: 320px;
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

.water-line {
  position: absolute;
  left: 0;
  right: 0;
  border-top: 1px dashed rgba(93, 226, 255, 0.95);
  pointer-events: none;
}

.water-line span {
  position: absolute;
  right: 8px;
  top: 4px;
  color: #8beaff;
  font-size: 10px;
  background: rgba(4, 30, 42, 0.72);
  padding: 1px 5px;
  border-radius: 3px;
}

.vision-box {
  position: absolute;
  border: 2px solid #ff625c;
  border-radius: 3px;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.35), 0 0 14px rgba(255, 98, 92, 0.45);
  pointer-events: none;
}

.vision-box.is-staff {
  border-color: #37d39b;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.35), 0 0 14px rgba(55, 211, 155, 0.35);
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

.vision-box.is-staff span {
  background: #1e9a72;
}

.vision-empty {
  min-width: 360px;
  min-height: 300px;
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

.stream-control {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.stream-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.stream-actions .btn {
  flex: 1 1 auto;
  white-space: nowrap;
}

.water-control {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.water-control input[type='range'] {
  width: 100%;
  accent-color: var(--primary);
}

.vision-status {
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.alert-banner {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  padding: 9px 10px;
  border-radius: 8px;
  border: 1px solid color-mix(in srgb, var(--danger) 35%, var(--border));
  background: color-mix(in srgb, var(--danger) 8%, var(--surface));
  color: var(--danger);
  font-size: 12px;
  line-height: 1.6;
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
</style>

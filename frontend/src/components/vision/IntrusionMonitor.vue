<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { useUiStore } from '@/stores/ui'
import { visionApi } from '@/api/vision'
import type { DetectionBox, IntrusionResult, VisionStreamStatus } from '@/api/types'
import AppIcon from '@/components/base/AppIcon.vue'

const props = defineProps<{ pondId?: number }>()
const emit = defineEmits<{ alertRaised: [] }>()
const ui = useUiStore()

const source = ref('')
const waterPercent = ref(35)
const status = ref<VisionStreamStatus | null>(null)
const loading = ref(false)
const error = ref('')
const fileInput = ref<HTMLInputElement | null>(null)
const videoElement = ref<HTMLVideoElement | null>(null)
const cameraStream = shallowRef<MediaStream | null>(null)
const cameraActive = ref(false)
const cameraResult = ref<IntrusionResult | null>(null)
const cameraAlertSaved = ref(false)
const cameraAlertMessage = ref('')
const cameras = ref<MediaDeviceInfo[]>([])
const selectedCameraId = ref('')

let timer: number | null = null
let cameraTimer: number | null = null
let polling = false
let cameraGeneration = 0
let cameraSessionId: string | null = null
let cameraSessionPondId: number | null = null
let cameraResetPromise: Promise<void> = Promise.resolve()

const detections = computed(() => cameraActive.value
  ? cameraResult.value?.detections ?? []
  : status.value?.detections ?? [])
const imageWidth = computed(() => cameraActive.value
  ? cameraResult.value?.imageWidth ?? videoElement.value?.videoWidth ?? 0
  : status.value?.imageWidth ?? 0)
const imageHeight = computed(() => cameraActive.value
  ? cameraResult.value?.imageHeight ?? videoElement.value?.videoHeight ?? 0
  : status.value?.imageHeight ?? 0)
const personCount = computed(() => cameraActive.value
  ? cameraResult.value?.personCount ?? 0
  : status.value?.personCount ?? 0)
const running = computed(() => cameraActive.value || status.value?.running === true)
const stateTone = computed(() => {
  if (cameraActive.value && cameraResult.value?.intrusion) return 'danger'
  if (cameraActive.value) return 'success'
  if (!status.value) return 'muted'
  if (status.value.drowningRisk) return 'danger'
  if (status.value.intruderCount > 0) return 'danger'
  return status.value.running ? 'success' : 'muted'
})
const stateText = computed(() => {
  if (cameraActive.value && cameraResult.value?.intrusion) return '检测到人员'
  if (cameraActive.value) return '摄像头监测中'
  if (!status.value) return '未启动'
  if (status.value.drowningRisk) return '溺水风险'
  if (status.value.intruderCount > 0) return '发现非工作人员'
  return status.value.running ? '区域正常' : '已停止'
})

function boxStyle(box: DetectionBox) {
  if (!imageWidth.value || !imageHeight.value) return {}
  return {
    left: `${(box.x / imageWidth.value) * 100}%`,
    top: `${(box.y / imageHeight.value) * 100}%`,
    width: `${(box.width / imageWidth.value) * 100}%`,
    height: `${(box.height / imageHeight.value) * 100}%`,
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

function stopCameraTracks() {
  if (cameraTimer !== null) {
    window.clearTimeout(cameraTimer)
    cameraTimer = null
  }
  const sessionId = cameraSessionId
  const pondId = cameraSessionPondId
  cameraStream.value?.getTracks().forEach((track) => track.stop())
  cameraStream.value = null
  cameraSessionId = null
  cameraSessionPondId = null
  if (sessionId && pondId && cameraActive.value) {
    cameraResetPromise = visionApi.resetCameraDetections(pondId, sessionId).catch((e) => {
      console.warn('重置摄像头告警判定失败', e)
    })
  } else if (sessionId && pondId) {
    cameraResetPromise = visionApi.resetCameraDetections(pondId, sessionId).catch((e) => {
      console.warn('清理摄像头会话失败', e)
    })
  }
  cameraActive.value = false
  cameraResult.value = null
  cameraAlertSaved.value = false
  cameraAlertMessage.value = ''
  if (videoElement.value) videoElement.value.srcObject = null
}

async function loadCameras() {
  cameras.value = (await navigator.mediaDevices.enumerateDevices())
    .filter((device) => device.kind === 'videoinput')
}

function handleDeviceChange() {
  void loadCameras().catch((e) => { error.value = (e as Error).message })
}

async function detectCameraFrame(generation: number) {
  const video = videoElement.value
  if (!video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !props.pondId) return

  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 640 / video.videoWidth, 640 / video.videoHeight)
  canvas.width = Math.round(video.videoWidth * scale)
  canvas.height = Math.round(video.videoHeight * scale)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('无法初始化摄像头画面分析')
  context.drawImage(video, 0, 0, canvas.width, canvas.height)
  const frame = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('无法生成摄像头抓拍图'))
    }, 'image/jpeg', 0.72)
  })
  if (!cameraActive.value || generation !== cameraGeneration) return

  const snapshot = new File([frame], 'camera-frame.jpg', { type: 'image/jpeg' })
  if (!cameraSessionId) throw new Error('摄像头监测会话尚未建立，请重新连接')
  const result = await visionApi.detect(snapshot, props.pondId, cameraSessionId)
  if (cameraActive.value && generation === cameraGeneration) {
    cameraResult.value = result
    if (result.alertState === 'raised') {
      cameraAlertSaved.value = true
      cameraAlertMessage.value = '已向告警中心登记人员提示，共检测到 ' + result.personCount + ' 人（60 秒内不重复登记）'
      ui.warn('摄像头发现人员，请核实现场情况')
      emit('alertRaised')
    } else if (result.personCount === 0) {
      cameraAlertSaved.value = false
      cameraAlertMessage.value = '当前画面未检测到人员'
    } else if (!cameraAlertSaved.value) {
      cameraAlertMessage.value = result.alertState === 'confirming'
        ? '已检测到人员，正在确认连续画面'
        : '人员仍可见，同类告警处于 60 秒冷却期，请查看告警中心'
    }
  }
}

async function runCameraDetection(generation: number) {
  if (!cameraActive.value || generation !== cameraGeneration) return
  try {
    await detectCameraFrame(generation)
  } catch (e) {
    if (generation === cameraGeneration) error.value = (e as Error).message
  } finally {
    if (cameraActive.value && generation === cameraGeneration) {
      cameraTimer = window.setTimeout(() => void runCameraDetection(generation), 1000)
    }
  }
}

async function startCamera() {
  const pondId = props.pondId
  if (!pondId) {
    error.value = '请先选择鱼塘'
    return
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    error.value = '浏览器无法访问摄像头，请使用 localhost 或 HTTPS 打开页面'
    return
  }

  cameraGeneration++
  stopCameraTracks()
  const generation = ++cameraGeneration
  clearTimer()
  loading.value = true
  error.value = ''
  cameraAlertSaved.value = false
  cameraAlertMessage.value = ''
  try {
    await cameraResetPromise
    if (status.value?.running) await visionApi.stopStream(pondId)
    status.value = null
    const sessionId = await visionApi.startCameraSession(pondId)
    cameraSessionId = sessionId
    cameraSessionPondId = pondId
    if (generation !== cameraGeneration) {
      await visionApi.resetCameraDetections(pondId, sessionId)
      if (cameraSessionId === sessionId) {
        cameraSessionId = null
        cameraSessionPondId = null
      }
      return
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        deviceId: selectedCameraId.value ? { exact: selectedCameraId.value } : undefined,
        width: { ideal: 640 },
        height: { ideal: 480 },
        frameRate: { ideal: 30, max: 30 },
      },
    })
    if (generation !== cameraGeneration) {
      stream.getTracks().forEach((track) => track.stop())
      await visionApi.resetCameraDetections(pondId, sessionId)
      if (cameraSessionId === sessionId) {
        cameraSessionId = null
        cameraSessionPondId = null
      }
      return
    }
    cameraStream.value = stream
    cameraActive.value = true
    await nextTick()
    const video = videoElement.value
    if (!video) throw new Error('摄像头预览未能初始化')
    video.srcObject = stream
    await video.play()
    await loadCameras()
    const trackCameraId = stream.getVideoTracks()[0]?.getSettings().deviceId
    if (trackCameraId) selectedCameraId.value = trackCameraId
    stream.getVideoTracks()[0]?.addEventListener('ended', () => {
      if (cameraActive.value && generation === cameraGeneration) {
        stopCameraTracks()
        error.value = '摄像头已断开，实时监测已停止'
      }
    }, { once: true })
    void runCameraDetection(generation)
  } catch (e) {
    if (generation !== cameraGeneration) return
    stopCameraTracks()
    if ((e as Error).name !== 'NotAllowedError' && (e as Error).name !== 'NotFoundError') {
      error.value = (e as Error).message
      return
    }
    if ((e as Error).name === 'NotAllowedError') {
      error.value = '摄像头权限未开启，请允许浏览器访问摄像头后重试'
    } else if ((e as Error).name === 'NotFoundError') {
      error.value = '未找到摄像头设备，请检查电脑摄像头或手机摄像头连接方式'
    } else {
      error.value = (e as Error).message
    }
  } finally {
    loading.value = false
  }
}

function changeCamera() {
  if (cameraActive.value) void startCamera()
}

async function poll() {
  if (polling || !props.pondId) return
  const generation = cameraGeneration
  const pondId = props.pondId
  polling = true
  try {
    const next = await visionApi.streamStatus(pondId)
    if (generation !== cameraGeneration || cameraActive.value) return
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
  cameraGeneration++
  stopCameraTracks()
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
  cameraGeneration++
  stopCameraTracks()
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
  cameraGeneration++
  stopCameraTracks()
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
  cameraGeneration++
  stopCameraTracks()
  if (previous && status.value?.running) {
    await visionApi.stopStream(previous).catch((e) => {
      error.value = (e as Error).message
    })
  }
  status.value = null
  error.value = ''
})

onBeforeUnmount(() => {
  clearTimer()
  cameraGeneration++
  stopCameraTracks()
  navigator.mediaDevices?.removeEventListener('devicechange', handleDeviceChange)
  if (props.pondId && status.value?.running) {
    void stopStreamOnUnmount(props.pondId)
  }
})

async function stopStreamOnUnmount(pondId: number) {
  try {
    await visionApi.stopStream(pondId)
  } catch (e) {
    console.warn('停止鱼塘视频流失败', e)
  }
}

navigator.mediaDevices?.addEventListener('devicechange', handleDeviceChange)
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
          <video v-if="cameraActive" ref="videoElement" autoplay muted playsinline aria-label="摄像头实时预览" />
          <img v-else-if="status?.image" :src="status.image" alt="视频监控画面" />
          <div
            v-if="cameraActive || status?.image"
            class="water-line"
            :style="{ top: `${(1 - waterPercent / 100) * 100}%` }"
          >
            <span>水域范围</span>
          </div>
          <template v-if="cameraActive || status">
            <div
              v-for="(box, index) in detections"
              :key="index"
              class="vision-box"
              :class="{ 'is-staff': box.staff }"
              :style="boxStyle(box)"
            >
              <span>{{ cameraActive ? '人员' : box.staff ? '工作人员' : '非工作人员' }} {{ confidenceText(box.confidence) }}</span>
            </div>
          </template>
          <div v-if="!cameraActive && !status?.image" class="vision-empty">
            <AppIcon name="camera" :size="28" />
            <strong>等待视频流</strong>
            <span>选择本机摄像头、视频地址或本地视频，开始监测</span>
          </div>
          <div v-if="loading" class="vision-loading">
            <span class="spinner" /> 正在连接视频流…
          </div>
        </div>

        <aside class="vision-side">
          <div class="stream-control">
            <button class="btn btn-sm" :disabled="loading || !pondId" @click="startCamera">
              <AppIcon name="camera" :size="13" /> {{ cameraActive ? '重新连接摄像头' : '电脑摄像头' }}
            </button>
            <select
              v-if="cameras.length > 1"
              v-model="selectedCameraId"
              class="input"
              aria-label="选择摄像头"
              @change="changeCamera"
            >
              <option v-for="(camera, index) in cameras" :key="camera.deviceId" :value="camera.deviceId">
                {{ camera.label || ('摄像头 ' + (index + 1)) }}
              </option>
            </select>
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

          <div v-if="status || cameraActive" class="vision-status">
            <span class="pill" :data-tone="stateTone"><i class="dot" />{{ cameraActive ? (cameraResult ? '实时识别中' : '摄像头已连接，等待分析') : status?.message }}</span>
            <div v-if="cameraActive ? cameraResult?.intrusion : status?.drowningRisk || (status?.intruderCount ?? 0) > 0" class="alert-banner">
              <AppIcon name="bell" :size="15" />
              <span v-if="cameraActive">画面中检测到 {{ cameraResult?.personCount }} 名人员，请结合现场情况确认。</span>
              <span v-else-if="status?.drowningRisk">水域内人员持续停留，已触发溺水风险告警。</span>
              <span v-else>检测到 {{ status?.intruderCount }} 名非工作人员进入监控区域，已触发告警。</span>
            </div>
            <div v-if="cameraActive" class="camera-alert-status" :data-saved="cameraAlertSaved">
              <AppIcon :name="cameraAlertSaved ? 'bell' : 'camera'" :size="14" />
              <span>{{ cameraAlertMessage || '正在识别，连续两次检测到人员后将登记站内预警' }}</span>
            </div>
            <div class="vision-metrics">
              <div><span>画面人数</span><b>{{ personCount }} 人</b></div>
              <div v-if="!cameraActive"><span>工作人员</span><b>{{ status?.staffCount ?? 0 }} 人</b></div>
              <div v-if="!cameraActive"><span>非工作人员</span><b>{{ status?.intruderCount ?? 0 }} 人</b></div>
              <div><span>识别模型</span><b>{{ cameraActive ? cameraResult?.model ?? 'YOLOv8n' : status?.model }}</b></div>
              <div><span>单帧耗时</span><b class="mono">{{ cameraActive ? cameraResult?.elapsedMs ?? '等待分析' : status?.elapsedMs }}{{ cameraActive && cameraResult ? ' ms' : '' }}</b></div>
            </div>
          </div>

          <p v-if="error" class="vision-error">{{ error }}</p>
          <p class="small muted">
            摄像头画面在本机浏览器连续预览，每秒抽取一张压缩图片进行人员识别。USB 安卓手机需支持 USB 网络摄像头模式或安装摄像头桥接软件。网络视频流仍由服务端 FFmpeg 按 1 fps 分析。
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

.vision-stage > img,
.vision-stage > video {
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

.camera-alert-status {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  padding: 8px 10px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--primary) 8%, var(--surface));
  color: var(--primary-strong);
  font-size: 12px;
  line-height: 1.5;
}

.camera-alert-status[data-saved='true'] {
  background: color-mix(in srgb, var(--danger) 9%, var(--surface));
  color: var(--danger);
}

@media (max-width: 1080px) {
  .vision-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>

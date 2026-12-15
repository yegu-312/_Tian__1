<script setup lang="ts">
/* ==== 鱼塘数字孪生卡片 ====
 * 3D 场景只是实时数据的另一种呈现：水色=溶氧、鱼群深度=缺氧程度、
 * 叶轮与水花=增氧机开关、光照=鱼塘时间。映射规则见 utils/pondTwin.ts。
 */
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import type { DoPoint, Realtime } from '@/api/types'
import { clockTime, doTone, num } from '@/utils/format'
import { skyGradient, sparkline, toTwinState } from '@/utils/pondTwin'
import type { PondTwinScene, ProbeAnchor, ProbeKey } from './pondScene'

const props = defineProps<{ live: Realtime; pondName?: string }>()

interface ProbeMeta {
  label: string
  unit: string
  digits: number
  read: (point: DoPoint) => number
  current: (live: Realtime) => number
}

const PROBES: Record<ProbeKey, ProbeMeta> = {
  do: { label: '溶解氧', unit: 'mg/L', digits: 2, read: (p) => p.doValue, current: (l) => l.currentDo },
  temp: { label: '水温', unit: '℃', digits: 1, read: (p) => p.temperature, current: (l) => l.temperature },
  ph: { label: 'pH', unit: '', digits: 2, read: (p) => p.ph, current: (l) => l.ph },
}
const SPARK_POINTS = 90
const SPARK_W = 220
const SPARK_H = 56

type Phase = 'idle' | 'loading' | 'ready' | 'unsupported' | 'error'

const host = ref<HTMLDivElement | null>(null)
const scene = shallowRef<PondTwinScene | null>(null)
const phase = ref<Phase>('idle')
const errorText = ref('')
const anchors = ref<ProbeAnchor[]>([])
const selected = ref<ProbeKey | null>(null)
const inView = ref(false)

const twin = computed(() => toTwinState(props.live))
const tone = computed(() => doTone[twin.value.level])
const sky = computed(() => skyGradient(twin.value.daylight))
const isNight = computed(() => twin.value.daylight < 0.15)

const panel = computed(() => {
  const key = selected.value
  if (!key) return null
  const meta = PROBES[key]
  const values = props.live.history.slice(-SPARK_POINTS).map(meta.read)
  return {
    key,
    meta,
    value: num(meta.current(props.live), meta.digits),
    min: values.length ? num(Math.min(...values), meta.digits) : '--',
    max: values.length ? num(Math.max(...values), meta.digits) : '--',
    line: sparkline(values, SPARK_W, SPARK_H),
  }
})

function anchorText(key: ProbeKey): string {
  const meta = PROBES[key]
  return `${meta.label} ${num(meta.current(props.live), meta.digits)}`
}

function toggleProbe(key: ProbeKey) {
  selected.value = selected.value === key ? null : key
}

function webglAvailable(): boolean {
  const canvas = document.createElement('canvas')
  return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'))
}

function prefersLowPower(): boolean {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  return reduced || (navigator.hardwareConcurrency ?? 8) <= 4
}

function syncActive() {
  scene.value?.setActive(inView.value && document.visibilityState === 'visible')
}

/** three 体积大，首次滚入视口才加载 */
async function createScene() {
  if (phase.value !== 'idle' || !host.value) return
  if (!webglAvailable()) {
    phase.value = 'unsupported'
    return
  }
  phase.value = 'loading'
  try {
    const { PondTwinScene } = await import('./pondScene')
    if (!host.value) return
    const instance = new PondTwinScene(host.value, {
      lowPower: prefersLowPower(),
      onPick: toggleProbe,
      onAnchors: (next) => {
        anchors.value = next
      },
    })
    instance.resize(host.value.clientWidth, host.value.clientHeight)
    instance.update(twin.value)
    scene.value = instance
    phase.value = 'ready'
    syncActive()
  } catch (e) {
    console.error('[PondTwin] 3D 场景初始化失败', e)
    errorText.value = e instanceof Error ? e.message : String(e)
    phase.value = 'error'
  }
}

watch(twin, (state) => scene.value?.update(state))

let intersection: IntersectionObserver | null = null
let resize: ResizeObserver | null = null

onMounted(() => {
  const el = host.value!
  intersection = new IntersectionObserver(([entry]) => {
    inView.value = entry.isIntersecting
    if (entry.isIntersecting) void createScene()
    syncActive()
  })
  intersection.observe(el)
  resize = new ResizeObserver(() => scene.value?.resize(el.clientWidth, el.clientHeight))
  resize.observe(el)
  document.addEventListener('visibilitychange', syncActive)
})

onBeforeUnmount(() => {
  intersection?.disconnect()
  resize?.disconnect()
  document.removeEventListener('visibilitychange', syncActive)
  scene.value?.dispose()
  scene.value = null
})
</script>

<template>
  <section class="twin glass-card">
    <header class="head">
      <div class="title">
        <h3>鱼塘数字孪生</h3>
        <p>{{ pondName || '当前鱼塘' }} · 拖拽旋转视角，点击探头查看曲线</p>
      </div>
      <div class="chips">
        <span class="chip" :class="`tone-${tone.tone}`">
          <i />溶氧{{ tone.text }} · {{ num(twin.doValue) }} mg/L
        </span>
        <span class="chip" :class="live.aeratorOn ? 'tone-warning' : 'tone-muted'">
          <i />增氧机{{ live.aeratorOn ? '运行中' : '已停机' }}
        </span>
        <span class="chip tone-info">
          <i />{{ isNight ? '夜间' : '白天' }} · {{ clockTime(live.pondTime) }}
        </span>
      </div>
    </header>

    <div class="stage" :style="{ background: sky }">
      <div ref="host" class="canvas-host" />

      <template v-if="phase === 'ready'">
        <button
          v-for="anchor in anchors"
          v-show="anchor.visible"
          :key="anchor.key"
          type="button"
          class="probe-tag"
          :class="[`probe-${anchor.key}`, { active: selected === anchor.key }]"
          :style="{ transform: `translate(${anchor.x}px, ${anchor.y}px) translate(-50%, -100%)` }"
          @click="toggleProbe(anchor.key)"
        >
          {{ anchorText(anchor.key) }}
        </button>
      </template>

      <div v-if="phase === 'loading' || phase === 'idle'" class="stage-tip">正在构建三维场景…</div>
      <div v-else-if="phase === 'unsupported'" class="stage-tip">
        当前浏览器不支持 WebGL，无法显示三维鱼塘；其余实时数据不受影响。
      </div>
      <div v-else-if="phase === 'error'" class="stage-tip">三维场景加载失败：{{ errorText }}</div>

      <transition name="fade">
        <aside v-if="panel" class="probe-panel" :class="`probe-${panel.key}`">
          <header>
            <strong>{{ panel.meta.label }}探头</strong>
            <button type="button" aria-label="关闭" @click="selected = null">×</button>
          </header>
          <div class="value">
            {{ panel.value }}<small>{{ panel.meta.unit }}</small>
          </div>
          <svg :viewBox="`0 0 ${SPARK_W} ${SPARK_H}`" preserveAspectRatio="none" class="spark">
            <polyline :points="panel.line" fill="none" stroke="currentColor" stroke-width="2" />
          </svg>
          <footer>近 {{ SPARK_POINTS }} 个采样 · 最低 {{ panel.min }} · 最高 {{ panel.max }}</footer>
        </aside>
      </transition>

      <ul class="legend">
        <li><b>水色</b>随溶氧由清变浊</li>
        <li><b>鱼群</b>缺氧时上浮聚集（浮头）</li>
        <li><b>叶轮</b>与增氧机开关同步</li>
        <li><b>光照</b>跟随鱼塘时间昼夜变化</li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
.twin {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 18px 20px 20px;
}

.head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.title h3 {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  color: var(--ink);
}

.title p {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--muted);
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 11px;
  border-radius: 999px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--chip-ink);
  background: var(--chip-bg);
}

.chip i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
}

.tone-success { --chip-ink: var(--success); --chip-bg: var(--success-soft); }
.tone-warning { --chip-ink: var(--warning); --chip-bg: var(--warning-soft); }
.tone-danger { --chip-ink: var(--danger); --chip-bg: var(--danger-soft); }
.tone-info { --chip-ink: var(--info); --chip-bg: var(--info-soft); }
.tone-muted { --chip-ink: var(--muted); --chip-bg: var(--muted-soft); }

.tone-danger i {
  animation: pulse 1.2s ease-in-out infinite;
}

.stage {
  position: relative;
  height: 480px;
  overflow: hidden;
  border-radius: var(--radius-md);
  transition: background 1.2s ease;
}

.canvas-host {
  position: absolute;
  inset: 0;
  cursor: grab;
}

.canvas-host:active {
  cursor: grabbing;
}

.canvas-host :deep(canvas) {
  display: block;
  width: 100%;
  height: 100%;
}

.stage-tip {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 24px;
  text-align: center;
  font-size: 14px;
  color: var(--ink-2);
}

.probe-do { --probe: var(--cyan); }
.probe-temp { --probe: var(--chart-temp); }
.probe-ph { --probe: var(--chart-ph); }

.probe-tag {
  position: absolute;
  top: 0;
  left: 0;
  padding: 4px 10px;
  border: 1px solid var(--glass-border);
  border-left: 3px solid var(--probe);
  border-radius: var(--radius-sm);
  background: var(--glass-strong);
  box-shadow: var(--shadow-sm);
  font-size: 12px;
  font-weight: 600;
  color: var(--ink);
  white-space: nowrap;
  cursor: pointer;
  transition: box-shadow 0.2s ease;
}

.probe-tag.active,
.probe-tag:hover {
  box-shadow: 0 0 0 2px var(--probe), var(--shadow-sm);
}

.probe-panel {
  position: absolute;
  top: 14px;
  right: 14px;
  width: 250px;
  padding: 12px 14px;
  border: 1px solid var(--glass-border);
  border-top: 3px solid var(--probe);
  border-radius: var(--radius-md);
  background: var(--glass-strong);
  box-shadow: var(--shadow-md);
  backdrop-filter: blur(8px);
}

.probe-panel header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  color: var(--ink-2);
}

.probe-panel header button {
  border: 0;
  background: none;
  font-size: 18px;
  line-height: 1;
  color: var(--muted);
  cursor: pointer;
}

.probe-panel .value {
  margin: 6px 0;
  font-size: 26px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--ink);
}

.probe-panel .value small {
  margin-left: 4px;
  font-size: 13px;
  font-weight: 500;
  color: var(--muted);
}

.spark {
  display: block;
  width: 100%;
  height: 56px;
  color: var(--probe);
}

.probe-panel footer {
  margin-top: 6px;
  font-size: 11.5px;
  color: var(--muted);
}

.legend {
  position: absolute;
  left: 14px;
  bottom: 14px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  max-width: calc(100% - 28px);
  margin: 0;
  padding: 0;
  list-style: none;
  pointer-events: none;
}

.legend li {
  padding: 4px 9px;
  border-radius: var(--radius-sm);
  background: var(--glass);
  font-size: 12px;
  color: var(--ink-2);
}

.legend b {
  margin-right: 4px;
  color: var(--ink);
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

@keyframes pulse {
  50% { opacity: 0.3; }
}

@media (max-width: 960px) {
  .stage {
    height: 340px;
  }

  .probe-panel {
    left: 14px;
    width: auto;
  }

  .legend {
    display: none;
  }
}
</style>

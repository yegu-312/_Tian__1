<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useRouter } from 'vue-router'
import AppIcon from '@/components/base/AppIcon.vue'
import { usePondStore } from '@/stores/pond'
import { useRealtimeStore } from '@/stores/realtime'
import { clockTime, dateTime, doTone, num } from '@/utils/format'
import { skyGradient, sparkline, toTwinState, visualDepth } from '@/utils/pondTwin'
import { smartApi } from '@/api/farm'
import { compareSchedule, type ScenarioComparison } from '@/utils/twinScenario'
import type { Realtime } from '@/api/types'
import type { Anchor, PondTwinScene, Quality } from '@/components/twin/pondScene'
import type { View } from '@/components/twin/camera'

const router = useRouter()
const { activePond, activePonds, activeId } = storeToRefs(usePondStore())
const { data: live, online, error, updatedAt } = storeToRefs(useRealtimeStore())
const host = ref<HTMLDivElement>()
const scene = shallowRef<PondTwinScene>()
const anchors = shallowRef<Anchor[]>([])
const progress = ref(0)
const stage = ref('初始化三维引擎')
const failure = ref('')
const quality = ref<Quality>(navigator.hardwareConcurrency <= 4 ? 'low' : 'medium')
const hour = ref<number | null>(null)
const hidden = ref(false)
const settings = ref(false)
const expanded = ref(false)
const fullscreen = ref(false)
const notice = ref('')
const scenarioPlan = shallowRef<Awaited<ReturnType<typeof smartApi.schedule>> | null>(null)
const scenarioError = ref('')
const scenarioComparison = computed<ScenarioComparison | null>(() => scenarioPlan.value ? compareSchedule(scenarioPlan.value) : null)
const scenarioLoading = ref(false)
let scenarioRequest = 0
const view = ref<View>('home')
const views = [
  ['home', '全景', 'camera'], ['aerator', '增氧机', 'fan'], ['probe', '浮标', 'droplet'],
  ['dive', '水下', 'waves'], ['slice', '剖面', 'layers'], ['tour', '巡航', 'play'],
] as const
const metric = ref<'doValue' | 'temperature' | 'ph' | 'ammonia'>('doValue')
const metrics = [
  ['doValue', '溶解氧', 'mg/L', 2], ['temperature', '水温', '°C', 1],
  ['ph', 'pH', '', 2], ['ammonia', '氨氮', 'mg/L', 3],
] as const
const selected = computed(() => metrics.find(item => item[0] === metric.value)!)
// 固定推演起点，后续轮询继续更新 live，退出即回到最新快照。
const forecast = shallowRef<Realtime | null>(null)
const index = ref(0)
const source = computed(() => forecast.value ?? live.value)
const point = computed(() => forecast.value?.prediction[index.value - 1])
const state = computed(() => source.value ? toTwinState(source.value, point.value) : null)
const values = computed(() => {
  const data = source.value
  if (!data) return []
  return (forecast.value ? data.prediction : data.history.slice(-90)).map(p => p[metric.value])
})
const chart = computed(() => sparkline(values.value, 220, 46))
const ready = computed(() => progress.value === 100 && !failure.value)
const status = computed(() => !online.value ? (live.value ? '快照' : '未连接') : live.value?.paused ? '仿真暂停' : '仿真在线')
const forecastLength = computed(() => (forecast.value?.prediction.at(-1)?.minuteOffset ?? 0) - (forecast.value?.elapsedMinutes ?? 0))
const lights = [['随塘时间', null], ['晴昼', 11], ['黄昏', 17.5], ['夜间', 22]] as const
function toggleForecast() {
  if (forecast.value) {
    forecast.value = null
    scenarioRequest++
    scenarioPlan.value = null
    scenarioError.value = ''
    scenarioLoading.value = false
    index.value = 0
    return
  }
  if (!live.value?.prediction.length) return
  forecast.value = live.value
  index.value = Math.min(30, live.value.prediction.length)
  if (metric.value === 'ammonia') metric.value = 'doValue'
  hour.value = null
  settings.value = false
  scenarioError.value = ''
  loadScenarioPlan()
}
async function loadScenarioPlan() {
  if (activeId.value == null) return
  const pondId = activeId.value
  const request = ++scenarioRequest
  scenarioLoading.value = true
  try {
    const plan = await smartApi.schedule(pondId, 'current')
    if (request === scenarioRequest && forecast.value && activeId.value === pondId) scenarioPlan.value = plan
  }
  catch (error) {
    console.error('[Twin] 推演方案加载失败', error)
    if (request === scenarioRequest && forecast.value && activeId.value === pondId) {
      scenarioError.value = error instanceof Error ? error.message : '双方案推演暂时不可用'
    }
  }
  finally { if (request === scenarioRequest) scenarioLoading.value = false }
}
function changePond(event: Event) {
  const pondId = (event.target as HTMLSelectElement).value
  void router.replace({ name: 'twin', query: { pondId } })
}
function move(key: View) {
  if (!ready.value) return
  settings.value = false
  view.value = view.value === 'tour' && key === 'tour' ? 'home' : key
  scene.value?.move(view.value)
}
function update() {
  scene.value?.update(state.value, hour.value, activePond.value?.avgDepth ?? null)
}
watch([state, hour, activePond], update)
watch(quality, value => scene.value?.setQuality(value))
watch(activeId, () => { scenarioRequest++; forecast.value = null; scenarioPlan.value = null; scenarioError.value = ''; scenarioLoading.value = false; hour.value = null; move('home') })
watch(live, data => { if (!data) forecast.value = null })

function fail(reason: unknown) {
  console.error('[Twin]', reason)
  failure.value = reason instanceof Error ? reason.message : '三维场景加载失败'
  scene.value?.dispose()
  scene.value = undefined
}
async function init() {
  failure.value = ''
  progress.value = 0
  view.value = 'home'
  hidden.value = false
  try {
    const { PondTwinScene } = await import('@/components/twin/pondScene')
    if (!host.value) return
    scene.value = new PondTwinScene(host.value, {
      progress(percent, label) { progress.value = percent; stage.value = label },
      pick: move, interrupt(key) { view.value = key },
      anchors(points) { anchors.value = points }, failed: fail,
    }, quality.value)
    update()
    await scene.value.load()
  } catch (error) { fail(error) }
}
async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch (error) {
    console.error(error)
    notice.value = '浏览器未允许全屏，可尝试 F11。'
  }
}
function onFullscreen() { fullscreen.value = Boolean(document.fullscreenElement) }
function onKey(e: KeyboardEvent) {
  if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement || e.ctrlKey || e.altKey || e.metaKey) return
  if (e.key === 'Escape') { hidden.value = false; settings.value = false }
  if (e.key.toLowerCase() === 'h') hidden.value = !hidden.value
  if (e.key === '0') move('home')
}
onMounted(() => {
  document.addEventListener('fullscreenchange', onFullscreen)
  window.addEventListener('keydown', onKey)
  void init()
})
onBeforeUnmount(() => {
  document.removeEventListener('fullscreenchange', onFullscreen)
  window.removeEventListener('keydown', onKey)
  scene.value?.dispose()
})
</script>
<template>
  <main class="twin" :class="{ forecasting: forecast }" :style="{ background: skyGradient(state?.daylight ?? 1) }">
    <div ref="host" class="world" @pointerdown="settings = false" />
    <section v-if="!ready" class="curtain" role="status">
      <div class="boot">
        <img src="/assets/brand/app-icon.svg" width="46" alt="" />
        <h1>数字孪生中心</h1>
        <template v-if="failure">
          <p>{{ failure }}</p>
          <button @click="init">重新加载</button>　<router-link to="/smart">返回智能调度</router-link>
        </template>
        <template v-else>
          <progress max="100" :value="progress" />
          <p>{{ stage }}　{{ progress }}%</p>
        </template>
      </div>
    </section>
    <template v-else-if="!hidden">
      <div class="shade" />
      <header>
        <div class="brand"><img src="/assets/brand/app-icon.svg" width="36" alt="AquaGuard" />
          <div><b>数字孪生中心</b><small>AQUAGUARD</small></div>
        </div>
        <select :value="activeId" aria-label="当前鱼塘" class="pond" @change="changePond">
          <option v-for="p in activePonds" :key="p.id" :value="p.id">{{ p.pondName }}</option>
        </select>
        <span class="link-state" :class="{ offline: !online }"><i />{{ status }}</span>
        <span class="data-badge">仿真数据 · 非现场实测</span>
        <span v-if="state" class="time">{{ forecast ? '推演' : '塘时' }}　{{ dateTime(state.pondTime) }}</span>
        <div class="actions">
          <button title="环境与画质" aria-label="环境与画质" :aria-pressed="settings" @click="settings = !settings"><AppIcon name="sliders" :size="19" /></button>
          <button title="隐藏界面 (H)" aria-label="隐藏界面" @click="hidden = true"><AppIcon name="eye" :size="19" /></button>
          <button :title="fullscreen ? '退出全屏' : '全屏'" aria-label="切换全屏" @click="toggleFullscreen"><AppIcon name="expand" :size="19" /></button>
        </div>
      </header>
      <div v-if="error || notice" class="alert" role="alert" @click="notice = ''">
        {{ notice || error }} <span v-if="!online && updatedAt"> · 保留 {{ new Date(updatedAt).toLocaleTimeString() }} 的数据</span>
      </div>
      <section v-if="settings" class="glass settings">
        <h3>环境模拟</h3>
        <div class="options"><button v-for="[label, value] in lights" :key="label" :aria-pressed="hour === value" @click="hour = value">{{ label }}</button></div>
        <p>只改变场景光照，不调整仿真时钟。</p>
        <h3>渲染画质</h3>
        <div class="options"><button v-for="(label, key) in { low:'流畅', medium:'均衡', high:'精细' }" :key="key" :aria-pressed="quality === key" @click="quality = key">{{ label }}</button></div>
        <p>拖动旋转 · 滚轮缩放 · 0 回到全景 · H 隐藏界面</p>
      </section>
      <template v-if="state && source">
        <aside class="glass monitor" :class="{ expanded }">
          <button class="panel-title" @click="expanded = !expanded">
            <strong><AppIcon name="waves" :size="18" />{{ forecast ? '预测水质' : '仿真水质' }}</strong>
            <span :class="state.level">溶氧{{ doTone[state.level].text }}</span>
          </button>
          <div class="readings">
            <button v-for="[key, label, unit, digits] in metrics" :key="key" :aria-pressed="metric === key" :disabled="key === 'ammonia' && !!forecast" @click="metric = key">
              <small>{{ label }}</small>
              <b>{{ key === 'ammonia' ? (forecast ? '—' : num(source.ammonia,digits)) : num(state[key], digits) }}</b> {{ unit }}
            </button>
          </div>
          <div v-if="chart" class="chart">
            <div>{{ selected[1] }} · {{ forecast ? '预测' : '近 ' + values.length + ' 点' }} <span>{{ num(Math.min(...values), selected[3]) }} – {{ num(Math.max(...values), selected[3]) }}</span></div>
            <svg viewBox="0 -4 220 54" preserveAspectRatio="none" aria-hidden="true">
              <defs><linearGradient id="fade" x1="0" x2="0" y1="0" y2="1"><stop stop-color="currentColor" stop-opacity=".28" /><stop offset="1" stop-color="currentColor" stop-opacity="0" /></linearGradient></defs>
              <path d="M0 0h220M0 23h220M0 46h220" stroke="#fff2" stroke-dasharray="3 5" />
              <polygon :points="'0,50 '+chart+' 220,50'" fill="url(#fade)" />
              <polyline :points="chart" fill="none" stroke="currentColor" stroke-width="1.6" />
              <path v-if="forecast" :d="'M'+220*(Math.max(1,index)-1)/Math.max(values.length-1,1)+' -4v54'" stroke="white" />
            </svg>
          </div>
          <button class="machine" @click="move('aerator')"><AppIcon name="fan" />增氧机 <b>{{ state.aeratorOn ? '运行中' : '已停机' }}</b></button>
          <div class="profile">{{ activePond?.species || '品种未登记' }} · {{ num(activePond?.areaMu, 1) }} 亩 · 平均水深 {{ num(activePond?.avgDepth, 1) }} m</div>
        </aside>
        <template v-if="view === 'home'">
          <button v-for="a in anchors" :key="a.device" class="pin" :style="{ left: a.x+'%', top: a.y+'%' }" @click="move(a.device)">
            <AppIcon :name="a.device === 'probe' ? 'droplet' : 'fan'" />
            {{ a.device === 'probe' ? '溶氧 ' + num(state.doValue) + ' mg/L' : '增氧机 · ' + (state.aeratorOn ? '运行中' : '已停机') }}
          </button>
        </template>
      </template>
      <div v-else class="waiting glass">{{ error ? '无可用数据 · 正在重连' : '正在连接监测数据…' }}</div>
      <div class="controls">
        <div class="caption">
          <span v-if="hour != null">光照模拟 · {{ lights.find(item => item[1] === hour)?.[0] }}</span>
          <span v-if="view === 'dive'">水下观察 · 鱼群与游动轨迹为示意</span>
          <span v-else-if="view === 'slice'">纵深示意 · 模型水深 {{ num(visualDepth(activePond?.avgDepth), 1) }} m</span>
          <span v-else-if="view === 'tour'">自动巡航中 · 拖动接管镜头</span>
          <span v-else-if="view === 'probe'">综合水质浮标 · {{ state ? clockTime(state.pondTime) : '等待采样' }}</span>
          <span v-else-if="view === 'aerator'">水车式增氧机 · 全塘开关状态</span>
          <span v-else>示范塘型 · 拖动旋转，滚轮缩放</span>
        </div>
        <section v-if="forecast && state" class="glass timeline">
          <div><strong>+{{ state.ahead }} 分钟 · {{ dateTime(state.pondTime) }}</strong><span>快照隔离推演 · 不写入仿真状态</span></div>
          <label>起点<input v-model.number="index" type="range" min="0" :max="forecast.prediction.length" aria-label="推演时间" />+{{ forecastLength }} 分钟</label>
        </section>
        <section v-if="scenarioPlan && scenarioComparison" class="glass scenario">
          <div class="scenario-head"><strong>双方案应急推演</strong><span>同次调度快照 · 24 小时</span></div>
          <div class="scenario-grid">
            <div><small>固定阈值基线</small><b>{{ num(scenarioPlan.baseline.minDo, 2) }} mg/L</b><span>最低溶氧 · 低氧 {{ scenarioPlan.baseline.minutesBelowFloor }} 分钟</span></div>
            <div><small>{{ scenarioPlan.feasible ? '调度方案' : '不可行调度尝试' }} · {{ scenarioPlan.selectedGear }} 档</small><b>{{ num(scenarioPlan.smart.minDo, 2) }} mg/L</b><span>最低溶氧 · 低氧 {{ scenarioPlan.smart.minutesBelowFloor }} 分钟</span></div>
          </div>
          <p v-if="scenarioComparison.recommended === 'neither'" class="scenario-danger">
            未找到满足安全底线 + 0.5 mg/L 余量线的调度候选。{{ scenarioComparison.baseline.band === 'critical' ? '固定阈值基线也已跌破安全底线，请优先处置风险。' : scenarioComparison.baseline.band === 'watch' ? '固定阈值基线未跌破底线，但没有达到调度余量线。' : '固定阈值基线满足余量线，当前未找到可行调度候选。' }}
          </p>
          <p v-else>推荐{{ scenarioComparison.recommended === 'smart' ? '调度方案' : '固定阈值基线' }} · 电费 ¥{{ num(scenarioPlan.smart.cost) }} / ¥{{ num(scenarioPlan.baseline.cost) }} · 启停 {{ scenarioPlan.smart.switches }} / {{ scenarioPlan.baseline.switches }} 次</p>
        </section>
        <div v-else-if="forecast && scenarioLoading" class="glass scenario loading">正在计算双方案风险…</div>
        <div v-else-if="forecast && scenarioError" class="glass scenario loading" role="alert">双方案推演失败：{{ scenarioError }}</div>
        <nav class="glass" aria-label="场景视角">
          <button v-for="[key, label, icon] in views" :key="key" :aria-pressed="key === view" @click="move(key)"><AppIcon :name="key === 'tour' && view === key ? 'pause' : icon" :size="18" />{{ key === 'tour' && view === key ? '停止' : label }}</button>
          <button class="predict" :aria-pressed="!!forecast" :disabled="!live?.prediction.length" @click="toggleForecast"><AppIcon name="chart" :size="18" />{{ forecast ? '退出推演' : '预测推演' }}</button>
        </nav>
      </div>
    </template>
    <button v-else class="restore glass" @click="hidden = false"><AppIcon name="eye" /> {{ forecast ? '推演中 · ' : '' }}显示界面</button>
  </main>
</template>
<style scoped>
.twin {
  position: fixed; inset: 0; overflow: hidden; isolation: isolate;
  font-size: 14px; color: #f5fcff; font-variant-numeric: tabular-nums;
  --mint: #72f5d1; --soft: #c7dce4; --edge: 26px;
}
.twin.forecasting { --mint: #ffdb88; }
.world, .curtain, .shade { position: absolute; inset: 0; }
.world :deep(canvas) { display: block; width: 100%; height: 100%; cursor: grab; }
.world :deep(canvas:active) { cursor: grabbing; }
.shade { pointer-events: none; background: linear-gradient(#001521be, transparent 17%, transparent 76%, #02182499); }
.glass, .pin, .actions, .pond, .alert {
  border: 1px solid #efffff38; border-radius: 16px; box-shadow: 0 8px 24px #001b2938;
  background: linear-gradient(118deg,#0a2838ed,#0a2838cf); backdrop-filter: blur(16px);
}
.twin button { background: transparent; border: 0; cursor: pointer; padding: 0; }
.twin button:disabled { cursor: default; opacity: .55; }
.twin button:focus-visible, select:focus-visible { outline: 2px solid var(--mint); }
.twin button, header, .brand, .actions, .link-state, .options, nav, .timeline label, .panel-title strong { display: flex; align-items: center; gap: 8px; }
.twin button { justify-content: center; }
.curtain { display: grid; place-items: center; background: linear-gradient(#001d35a8,#001623f5), url('/assets/background/pond-dashboard-background.png') center/cover, #061e30; }
.boot { text-align: center; max-width: 360px; padding: 16px; }
.boot h1 { margin: 12px 0; font-size: 26px; letter-spacing: 4px; }
.boot p, .settings p { color: var(--soft); font-size: 12px; margin-top: 8px; }
.boot button { display: inline-block; margin-top: 16px; color: var(--mint); }
progress { width: 260px; height: 6px; accent-color: var(--mint); }
header { position: absolute; inset: 0 0 auto; z-index: 4; gap: 22px; padding: 20px var(--edge); text-shadow: 0 1px 5px #0016219c; }
.brand { gap: 12px; white-space: nowrap; }
.brand b { font-size: 19px; letter-spacing: 1px; line-height: 1; }
.brand small { display: block; letter-spacing: 3.5px; line-height: 1.3; font-size: 10px; }
.pond { border-radius: 10px; padding: 8px 11px; max-width: 22vw; cursor: pointer; background: #0624339c; }
.pond option { background: #092e40; }
.link-state { margin-left: auto; font-size: 13px; }
.link-state i { width: 7px; height: 7px; background: #61f7bb; border-radius: 50%; box-shadow: 0 0 10px #61f7bb; }
.offline i { background: #ff965a; box-shadow: none; }
.time { font-weight: 600; }
.data-badge { color: #d2e6ee; font-size: 11px; white-space: nowrap; }
.actions { gap: 0; padding: 3px; border-radius: 12px; }
.actions button { width: 36px; height: 34px; border-radius: 8px; }
.settings, .monitor, .waiting { position: absolute; z-index: 3; padding: 17px; }
.settings { right: var(--edge); top: 78px; width: 307px; z-index: 5; }
.settings h3 { font-size: 14px; margin: 0 0 9px; }
.settings p + h3 { margin-top: 18px; }
.options { background: #0019257a; border-radius: 9px; gap: 0; padding: 3px; }
.options button { flex: 1; padding: 6px 0; font-size: 13px; border-radius: 7px; }
.waiting, .monitor { top: 105px; left: var(--edge); }
.monitor { width: 248px; }
.panel-title { justify-content: space-between !important; width: 100%; }
.panel-title strong { font-size: 15px; }
.panel-title span { color: #65f8bf; font-size: 12px; }
.panel-title .bad { color: #ff968a; }
.panel-title .warn { color: #ffd078; }
.readings { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin: 15px -5px; }
.readings button { display: block; text-align: left; color: var(--soft); font-size: 11px; padding: 6px 8px; border-radius: 8px; }
.readings small { display: block; font-size: 12px; }
.readings b { font: 600 21px/1.4 var(--font-sans); color: white; }
.readings [aria-pressed=true] { background: #ffffff12; }
.readings [aria-pressed=true] b { color: var(--mint); }
.chart, .profile { color: var(--soft); font-size: 11px; }
.chart span { float: right; }
.chart svg { display: block; width: 100%; margin: 8px 0 14px; color: var(--mint); }
.twin .machine { width: 100%; font-size: 13px; padding: 13px 0 8px; border-top: 1px solid #fff3; }
.machine b { margin-left: auto; color: var(--mint); }
.twin .pin, .twin .restore { position: absolute; background: #092f3cdb; color: white; padding: 7px 12px; border: 1px solid #f4ffff7a; border-radius: 12px; font-size: 12px; white-space: nowrap; }
.pin { transform: translate(-50%,calc(-100% - 24px)); }
.pin::after, .pin::before { content: ''; position: absolute; top: 100%; height: 22px; width: 1px; background: #fffe; }
.pin::before { top: calc(100% + 20px); border-radius: 50%; width: 7px; height: 7px; background: var(--mint); box-shadow: 0 0 0 5px #edfffe50; }
.restore { right: var(--edge); top: var(--edge); opacity: .68; }
.alert { position: absolute; top: 80px; left: 50%; transform: translateX(-50%); color: #ffdc8f; padding: 7px 20px; z-index: 5; }
.controls { position: absolute; z-index: 3; bottom: var(--edge); width: max-content; max-width: calc(100% - 24px); left: 50%; transform: translateX(-50%); }
.caption { margin-bottom: 11px; font-size: 12px; text-align: center; pointer-events: none; }
.caption span { margin: 0 4px; padding: 4px 10px; border-radius: 8px; background: #041e2f92; color: white; }
nav { padding: 8px; gap: 3px; }
nav button { flex: 1 0 auto; padding: 11px clamp(8px, 1.2vw, 22px) !important; border-radius: 10px; }
.predict { color: var(--mint); }
.twin button:hover:not(:disabled) { background-color: #ffffff20; }
nav button[aria-pressed=true], .options button[aria-pressed=true], .actions button[aria-pressed=true] { background: var(--mint) !important; color: #09303a; font-weight: 600; }
.timeline { padding: 12px 20px; margin-bottom: 8px; border-color: #fbc27666; }
.timeline strong { color: var(--mint); }
.timeline span { float: right; color: var(--soft); font-size: 12px; }
.timeline label { margin-top: 8px; font-size: 12px; }
.timeline input { flex: 1; accent-color: var(--mint); cursor: pointer; }
.scenario { width: min(540px, calc(100vw - 32px)); margin: 0 auto 8px; padding: 13px 16px; border-color: #fbc27666; }
.scenario-head { display: flex; justify-content: space-between; gap: 16px; color: var(--mint); }
.scenario-head span, .scenario-grid span { color: var(--soft); font-size: 11px; }
.scenario-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 10px; }
.scenario-grid > div { display: grid; gap: 2px; padding: 8px; background: #0019257a; border-radius: 8px; }
.scenario-grid small { color: var(--soft); }
.scenario-grid b { font-size: 18px; }
.scenario p, .scenario-danger { margin: 10px 0 0; color: var(--soft); font-size: 12px; }
.scenario-danger { color: #ffb28d !important; }
.scenario.loading { color: var(--soft); text-align: center; }
@media(max-width: 960px), (max-height: 680px) {
  .twin { --edge: 12px; }
  header { gap: 10px; padding-block: 10px; }
  .monitor { top: 65px; width: 215px; padding: 12px; }
  .monitor:not(.expanded) :is(.readings,.chart,.profile,.machine) { display: none; }
  .monitor .panel-title::after { content: '⌄'; }
  .time { display:none; }
  .settings { top: 65px; }
  .alert { top: 120px; }
  .monitor.expanded { max-height: 65vh; overflow: auto; z-index: 6; }
  .readings b { font-size: 18px; }
}
@media(max-width: 690px) {
  .brand div, .link-state, .data-badge { display: none; }
  .pond { max-width: 49vw; font-size: 13px; }
  .actions { margin-left: auto; }
  nav { gap: 1px; padding: 4px; }
  nav button { flex-direction: column; font-size: 11px; gap: 3px !important; padding: 8px 4px !important; }
  .controls { width: 100%; }
  .caption, .timeline span { font-size: 10px; }
  .timeline span { float: none; display: block; }
  .pin { max-width: 123px; font-size: 10px !important; }
  .pin svg { display: none; }
}
</style>

<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import dayjs from 'dayjs'
import { useAuthStore } from '@/stores/auth'
import { usePondStore } from '@/stores/pond'
import { monitorApi, alertApi } from '@/api/farm'
import type { Alert, Realtime } from '@/api/types'
import AppIcon from '@/components/base/AppIcon.vue'
import AlertDetailDrawer from '@/components/base/AlertDetailDrawer.vue'
const IntrusionMonitor = defineAsyncComponent(() => import('@/components/vision/IntrusionMonitor.vue'))
const router = useRouter()
const auth = useAuthStore()
const store = usePondStore()
const tabs = [['塘口','waves'], ['预警','bell'], ['监控','eye'], ['我的','user']] as const
const tab = ref(0)
const ready = ref(false)
const live = ref<Realtime>()
const selected = ref<Alert|null>(null)
const items = ref<Alert[]>([])
const page = ref(1)
const pages = ref(0)
const pending = ref(0)
const onlyPending = ref(true)
const error = ref('')
const busy = ref(false)
const saving = ref(false)
const pond = computed(() => ready.value ? store.resolveActivePond(undefined) : null)
const oxygen = computed(() => {
  const r = live.value
  if (!r) return ''
  if (r.currentDo < r.thresholds.safetyFloor) return '低于安全下限'
  if (r.currentDo < r.thresholds.onThreshold) return '低于开机阈值'
  return r.currentDo === r.thresholds.onThreshold ? '达到开机阈值' : '高于开机阈值'
})
let version = 0
let timer: number
function showError(e: unknown) {
  error.value = e instanceof Error ? e.message : '网络异常，请重新加载'
}
async function refresh(target = page.value) {
  const pondId = pond.value?.id
  if (!pondId) return
  const request = ++version
  busy.value = true
  const pendingMode = tab.value !== 1 || onlyPending.value
  try {
    const [measurement, list, count] = await Promise.all([
      monitorApi.realtime({ pondId, predictMinutes: 0, historyLimit: 1 }),
      alertApi.list({ pondId, page: target, size: tab.value === 1 ? 6 : 1, status: pendingMode ? 'pending' : undefined }),
      pendingMode ? null : alertApi.list({ pondId, status: 'pending', size: 1 }),
    ])
    if (request !== version) return
    if (target > 1 && !list.records.length) return void refresh(1)
    live.value = measurement
    items.value = list.records
    page.value = target
    pages.value = list.pages
    pending.value = count?.total ?? list.total
    error.value = ''
  } catch (e) {
    if (request === version) showError(e)
  } finally {
    if (request === version) busy.value = false
  }
}
function change(id: number) {
  store.select(id)
  live.value = undefined
  selected.value = null
  pending.value = 0
  switchTab(tab.value)
}
function switchTab(index: number) {
  tab.value = index
  items.value = []
  page.value = 1
  pages.value = 0
  if (index !== 3) refresh(1)
  window.scrollTo(0,0)
}
async function init() {
  error.value = ''
  try {
    await store.load()
    ready.value = true
    if (pond.value) change(pond.value.id)
  } catch (e) { showError(e) }
}
async function act(a: Alert) {
  const ack = a.status === 'pending'
  const note = ack ? '' : window.prompt('填写本次处置记录（最多 255 字）')?.trim()
  if (!ack && !note) return
  if (note && note.length > 255) { error.value = '处置记录不能超过 255 字'; return }
  if (!window.confirm(pond.value?.pondName + ' · ' + a.alertTypeDesc + (ack ? '，确认已知悉？' : '，提交处置记录？'))) return
  saving.value = true
  try {
    if (ack) await alertApi.ack(a.id)
    else await alertApi.handle(a.id, note!)
    await refresh()
  } catch (e) { showError(e) } finally { saving.value = false }
}
async function logout() {
  await auth.logout()
  await router.replace('/login')
}
function resume() {
  if (!document.hidden && !busy.value && tab.value !== 3) refresh()
}
onMounted(() => {
  init()
  timer = window.setInterval(resume, 15000)
  document.addEventListener('visibilitychange', resume)
})
onBeforeUnmount(() => {
  version++
  clearInterval(timer)
  document.removeEventListener('visibilitychange', resume)
})
</script>
<template>
  <main class="duty">
    <header><img src="/assets/brand/app-icon.svg" alt="" width="34"/> <b>AquaGuard</b><span>移动值守</span>
      <button v-if="pond && tab!==3" :disabled="busy" @click="refresh()"><AppIcon name="rewind"/> {{ busy ? '更新中' : '刷新' }}</button>
    </header>
    <div v-if="error" class="problem" role="alert">{{ error }} · 数据可能过期 <button @click="ready ? refresh() : init()">重试</button></div>
    <template v-if="tab===3">
      <article><h2>{{ auth.displayName }}</h2><p>已接入 {{ store.activePonds.length }} 口塘</p></article>
      <article><RouterLink to="/overview?desktop=1">进入网页版　›</RouterLink><RouterLink to="/pond-apply">申请建塘　›</RouterLink><button @click="logout">退出登录</button></article>
    </template>
    <template v-else-if="pond">
      <select aria-label="切换塘口" :value="pond.id" @change="change(Number(($event.target as HTMLSelectElement).value))">
        <option v-for="p in store.activePonds" :key="p.id" :value="p.id">{{ p.pondName }}</option>
      </select>
      <template v-if="tab===0 && live">
        <section class="water" :class="{ low: live.currentDo < live.thresholds.onThreshold }">
          <div class="line"><span>溶解氧 · mg/L</span><span>{{ live.paused ? '已暂停' : '塘口时间' }} {{ dayjs(live.pondTime).format('HH:mm:ss') }}</span></div>
          <strong>{{ live.currentDo.toFixed(2) }}</strong><b>{{ oxygen }}</b>
          <div class="line"><span>开机阈值 {{ live.thresholds.onThreshold }} mg/L</span><span><AppIcon name="fan"/> 增氧机{{ live.aeratorOn ? '运行中' : '待机' }}</span></div>
        </section>
        <article class="metrics">
          <div>水温<b>{{ live.temperature }}°C</b><small>{{ live.temperatureStatus.statusDesc }}</small></div>
          <div>pH<b>{{ live.ph }}</b><small>{{ live.phStatus.statusDesc }}</small></div>
          <div>氨氮<b>{{ live.ammonia }}</b><small>mg/L</small></div>
        </article>
        <article><button class="line" @click="onlyPending=true; switchTab(1)"><b>待确认预警</b><span>{{ pending }} 条　›</span></button>
          <button v-if="items[0]" class="message" @click="selected=items[0]">{{ items[0].message }}</button>
          <p v-else-if="!busy">本塘暂无待确认预警</p>
        </article>
        <article><button class="line" @click="switchTab(2)"><b><AppIcon name="eye"/> 视频监控</b><span>查看画面　›</span></button>
          <p>{{ pond.addressRegion }}　{{ pond.species }}　{{ pond.areaMu ? pond.areaMu+' 亩' : '' }}</p></article>
      </template>
      <template v-else-if="tab===1">
        <div class="line"><h2>塘口预警</h2><button @click="onlyPending=!onlyPending; switchTab(1)">{{ onlyPending ? '查看全部记录' : '只看待确认' }}</button></div>
        <article v-for="a in items" :key="a.id">
          <div class="line"><b>{{ a.levelDesc }} · {{ a.statusDesc }}</b><small>{{ dayjs(a.pondTime).format('MM-DD HH:mm') }}</small></div>
          <button class="message" @click="selected=a">{{ a.message }}　›</button>
          <button v-if="a.status==='pending' || !a.handledAt" :disabled="saving" @click="act(a)">{{ a.status==='pending' ? '确认知悉' : '填写处置记录' }}</button>
        </article>
        <p v-if="!busy && !error && !items.length">暂无{{ onlyPending ? '待确认' : '' }}预警</p>
        <div v-if="pages>1" class="line"><button :disabled="page===1" @click="refresh(page-1)">上一页</button>{{ page }}/{{ pages }}<button :disabled="page>=pages" @click="refresh(page+1)">下一页</button></div>
      </template>
      <template v-else-if="tab===2"><IntrusionMonitor :pond-id="pond.id" @alert-raised="refresh()"/><p>切换塘口或离开监控页会结束本次监控。手机摄像头需 HTTPS 或本机访问并授权。</p></template>
      <p v-else-if="busy">正在读取水质…</p>
    </template>
    <article v-else-if="ready">暂无已接入塘口。<RouterLink to="/pond-apply">申请建塘 ›</RouterLink></article>
    <p v-else-if="!error">正在获取塘口…</p>
    <nav><button v-for="([label,icon],i) in tabs" :key="label" :aria-current="tab===i?'page':undefined" @click="switchTab(i)"><AppIcon :name="icon" :size="22"/>{{ label }}<i v-if="i===1 && pending">{{ pending }}</i></button></nav>
    <AlertDetailDrawer :alert="selected" @close="selected=null"/>
  </main>
</template>
<style scoped>
.duty { max-width:540px; margin:auto; padding:16px 16px calc(88px + env(safe-area-inset-bottom)); min-height:100dvh; background:linear-gradient(165deg,var(--sky-200),var(--sky-50) 66%); font-size:14px; color:var(--ink); overflow-wrap:anywhere }
header,.line,.metrics,nav { display:flex; align-items:center; justify-content:space-between; gap:8px }
header b { font-size:18px } header span,small,p { color:var(--ink-2) } header button { margin-left:auto }
.duty button,.duty a { min-height:44px; cursor:pointer; padding:6px 0; border:none; background:none; color:var(--primary-strong); font-weight:600 }
.duty a { display:block }
.duty select,article,.water,.problem { width:100%; margin:12px 0; padding:16px; border:1px solid var(--glass-border); border-radius:20px; background:var(--glass-strong); box-shadow:0 6px 22px #1a70950d }
.duty select { font-weight:700; font-size:18px; padding:12px; margin-bottom:0 }
.water { color:white; background:linear-gradient(100deg,#053656ee,#005376af),url('/assets/pond-fullscreen.webp') center / cover; padding:20px 16px }
.water strong { display:inline-block; font-size:48px; margin:10px 12px 10px 0; line-height:1.6 }
.water .line { font-size:12px }
.water.low { background:linear-gradient(130deg,#973d2b,#ba5b29) }
.metrics div { flex:1; text-align:center; color:var(--ink-2) }
.metrics b { display:block; font-size:20px; color:var(--ink) }
.metrics div+div { border-left:1px solid var(--sky-200) }
.problem { color:#983c22 }
.duty .message { text-align:left; color:var(--ink-2); font-weight:400; display:block }
button.line { width:100% }button.line b { color:var(--ink); font-size:16px }
.duty nav { position:fixed; z-index:10; bottom:0; left:50%; transform:translateX(-50%); width:min(100%,540px); padding:6px 12px calc(6px + env(safe-area-inset-bottom)); background:white; box-shadow:var(--glass-shadow) }
.duty nav button { position:relative; flex:1; display:grid; justify-items:center; gap:3px; font-size:12px; color:var(--ink-2) }
.duty nav button[aria-current] { color:var(--primary-strong); background:var(--sky-100); border-radius:16px }
nav i { position:absolute; top:0; left:60%; font-style:normal; color:white; background:var(--danger); padding:0 6px; border-radius:10px }
.duty :deep(.vision-card) { margin-top:14px }
.duty :deep(.vision-grid) { grid-template-columns:minmax(0,1fr) }
.duty :deep(.vision-stage) { min-height:160px }
.duty :deep(.vision-side),.duty :deep(.stream-control) { min-width:0 }
.duty :deep(.vision-card button) { min-height:44px }
.duty :deep(.card-head),.duty :deep(.stream-actions) { flex-wrap:wrap }
@media(max-width:360px){.duty { padding-inline:10px } header span { display:none }.water strong { font-size:39px }}
</style>

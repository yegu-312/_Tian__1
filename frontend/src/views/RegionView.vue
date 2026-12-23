<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import dayjs from 'dayjs'
import { allRegionFeatures } from '@/assets/geo'
import { mapStat, regionFor } from '@/utils/regionOverview'
import { adminApi } from '@/api/admin'
import type { AdminPond, Alert, RegionOverview } from '@/api/types'
import AlertDetailDrawer from '@/components/base/AlertDetailDrawer.vue'
import EChart from '@/components/base/EChart.vue'
import type { EChartsOption } from 'echarts'

const route = useRoute()
const scope = computed(() => regionFor(route.params.code))
const data = ref<RegionOverview>()
const stats = computed(() => data.value?.totals)
const selectedAlert = ref<Alert | null>(null)
const trendPanel = ref<HTMLElement>()
const alerts = ref<Alert[]>([])
const ponds = ref<AdminPond[]>([])
const page = ref(1)
const pages = ref(0)
const keyword = ref('')
const status = ref('')
const trendId = ref<number>()
const error = ref('')
const copyText = ref('复制链接')
const districts = computed(() => allRegionFeatures.filter(f => f.properties.parent?.adcode === scope.value?.city.adcode)
  .map(f => mapStat(f, data.value?.children[f.properties.name])))
const chart = computed<EChartsOption>(() => ({
  grid: { left: 36, top: 18, bottom: 28, right: 18 },
  tooltip: {
    trigger: 'axis',
    backgroundColor: '#ffffff',
    borderColor: '#d5ecf9',
    borderWidth: 1,
    textStyle: { color: '#173d62' },
    extraCssText: 'box-shadow: 0 10px 26px rgba(27, 96, 142, .14); border-radius: 10px;',
  },
  xAxis: { type: 'category', boundaryGap: false, axisLabel: { color: '#7896af', hideOverlap: true },
    axisLine: { lineStyle: { color: '#d5ecf9' } },
    data: data.value?.trend.map(p => trendId.value ? dayjs(p.time).format('MM/DD HH:mm') : dayjs(p.time).format('HH:mm') + ' · ' + p.count + '塘') },
  yAxis: { type: 'value', scale: true, splitNumber: 4, axisLabel: { color: '#7896af' }, axisLine: { show: false }, splitLine: { lineStyle: { color: '#eaf6fd' } } },
  series: [{ name: '溶氧 mg/L', type: 'line', showSymbol: false, color: '#168fdb', smooth: true, lineStyle: { width: 2.5 }, areaStyle: { color: 'rgba(22, 143, 219, .14)' },
    data: data.value?.trend.map(p => Number(p.value.toFixed(2))) }],
}))
let generation = 0
async function load(target = 1) {
  const id = ++generation
  const region = scope.value
  if (!region) return
  const { params } = region
  error.value = ''
  try {
    const [overview, warnings, list] = await Promise.all([
      adminApi.region({ ...params, pondId: trendId.value }),
      adminApi.alerts({ ...params, status: 'pending', size: 4 }),
      region.district ? adminApi.ponds({ ...params, page: target, size: 6, lifecycle: 'active', keyword: keyword.value.trim(), status: status.value }) : null,
    ])
    if (id !== generation) return
    data.value = overview
    alerts.value = warnings.records
    ponds.value = list?.records ?? []
    page.value = target
    pages.value = list?.pages ?? 0
  } catch (e) {
    if (id === generation) error.value = e instanceof Error ? e.message : '区域数据未加载'
  }
}
watch(scope, () => {
  selectedAlert.value = null
  alerts.value = []
  ponds.value = []
  data.value = undefined
  trendId.value = undefined
  keyword.value = status.value = ''
  copyText.value = '复制链接'
  load()
}, { immediate: true })
async function showTrend(pondId: number) {
  trendId.value = pondId
  await load(page.value)
  await nextTick()
  if (!error.value && trendId.value === pondId) {
    trendPanel.value?.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }
}
async function copy() {
  try {
    await navigator.clipboard.writeText(location.href)
    copyText.value = '链接已复制'
  } catch {
    copyText.value = '请复制浏览器地址'
  }
}
</script>
<template>
  <main class="region">
    <div class="wrap">
      <nav class="topbar">
        <div class="topbar-left">
          <span class="brand-mark" aria-hidden="true">A</span>
          <span class="brand-name">AquaGuard</span>
          <span class="topbar-divider" aria-hidden="true" />
          <RouterLink class="back-link" :to="{path:'/screen', query:{city: scope?.city.adcode}}">← 返回运营地图</RouterLink>
          <RouterLink v-if="scope?.district" class="city-link" :to="'/screen/region/' + scope.city.adcode">{{ scope.city.name }}总览</RouterLink>
        </div>
        <button class="copy-button" type="button" @click="copy">{{ copyText }}</button>
      </nav>
      <h2 v-if="!scope">未找到该行政区，请从江西省地图重新选择。</h2>
      <template v-else>
        <header class="hero">
          <img class="hero-image" src="/assets/pond-fullscreen.webp" alt="鱼塘监测场景图" />
          <div class="hero-overlay" aria-hidden="true" />
          <div class="hero-content">
            <div class="hero-kicker">江西省　/　{{ scope.district ? scope.city.name : '设区市' }}　·　{{ scope.place.adcode }}</div>
            <h1>{{ scope.place.name }}</h1>
            <p class="hero-subtitle">
              <span class="live-dot" aria-hidden="true" />
              {{ scope.district ? '县域养殖监测' : districts.length + ' 个县区 · 养殖运行概览' }}
              <span class="hero-time">{{ data ? dayjs(data.asOf).format('MM-DD HH:mm') : '数据同步中' }}</span>
            </p>
          </div>
          <div class="hero-badge"><span class="badge-dot" />实时监测<span>水质 · 设备 · 预警</span></div>
          <small class="hero-credit">鱼塘场景图 · 本地项目素材</small>
        </header>
        <p v-if="error" class="state-message error-message" role="alert">{{ error }} <button class="btn btn-ghost" type="button" @click="load(page)">重试</button></p>
        <p v-else-if="!stats" class="state-message">正在汇总塘口数据…</p>
        <template v-if="stats && data">
          <section class="metrics">
            <article v-for="[label,value] in [['已接入 / 口',stats.approved],['水面 / 亩',stats.areaMu.toFixed(1)],['平均溶氧 / mg/L',stats.avgDo?.toFixed(2) ?? '—'],['增氧运行 / 台',stats.running],['待审 / 条',stats.pendingCreate+stats.pendingDispose],['待确认 / 条',stats.urgent+stats.warn+stats.info]]" :key="label" class="metric-card">
              <span class="metric-label">{{ label }}</span>
              <strong class="metric-value">{{ value }}</strong>
            </article>
          </section>
          <div class="panels">
            <article ref="trendPanel" class="panel">
              <div class="panel-head"><div><span class="section-kicker">水质趋势</span><h2>溶氧变化</h2></div>
                <select v-if="scope.district" class="select" aria-label="趋势塘口" v-model="trendId" @change="load(page)">
                  <option :value="undefined">区域均值</option><option v-for="p in data.options" :key="p.pondId" :value="p.pondId">{{ p.pondName }}</option>
                </select>
              </div>
              <EChart v-if="data.trend.length" :option="chart" height="210px"/><p v-else class="empty">暂无采样</p>
              <small class="panel-note">{{ trendId ? '单塘最近 120 个采样点' : '近 24 小时 · 每 2 小时取各塘末次读数等权平均，标注时段终点和参与塘数' }}</small>
            </article>
            <article class="panel alerts-panel"><div class="panel-head"><div><span class="section-kicker">风险动态</span><h2>待确认预警</h2></div><span class="alert-count">{{ alerts.length }} 条</span></div>
              <div class="alert-summary"><span data-tone="danger">紧急 {{ stats.urgent }}</span><span data-tone="warning">警告 {{ stats.warn }}</span><span data-tone="info">提示 {{ stats.info }}</span></div>
              <p v-if="!alerts.length" class="empty">当前区域暂无待确认预警</p>
              <button v-for="a in alerts" :key="a.id" class="notice" type="button" @click="selectedAlert=a"><b>{{ a.pondName }}</b><span>{{ a.alertTypeDesc }} · {{ dayjs(a.pondTime).format('HH:mm') }} <i>›</i></span></button>
            </article>
          </div>
          <article v-if="!scope.district" class="panel"><div class="panel-head"><div><span class="section-kicker">行政区划</span><h2>下辖县区</h2></div><span class="panel-note">{{ districts.length }} 个县区</span></div><section class="counties">
            <RouterLink v-for="c in districts" :key="c.adcode" :to="'/screen/region/' + c.adcode">
              <div class="county-row"><b>{{ c.name }}</b><span>↗</span></div><small>{{ c.approved }} 口塘　·　{{ c.warnings }} 条待确认</small>
            </RouterLink>
          </section></article>
          <article v-else class="panel ponds-panel">
            <form class="pond-toolbar" @submit.prevent="load()"><div><span class="section-kicker">塘口管理</span><h2>已接入塘口</h2></div><div class="pond-filters"><input class="input" v-model="keyword" aria-label="搜索塘口" placeholder="搜索塘口"/><select class="select" aria-label="状态" v-model="status" @change="load()"><option value="">全部状态</option><option>在养</option><option>停养</option></select><button class="btn btn-primary" type="submit">查询</button></div></form>
            <p v-if="!ponds.length" class="empty">没有符合条件的塘口</p>
            <div class="pond" v-for="p in ponds" :key="p.id"><b>{{ p.pondName }}</b><span>{{ p.species || '—' }} · {{ p.areaMu ?? '—' }} 亩</span><span>{{ p.status }}</span><button @click="showTrend(p.id)">查看曲线 ↑</button></div>
            <div class="pager" v-if="pages>1"><button class="btn btn-sm" type="button" :disabled="page===1" @click="load(page-1)">上一页</button><span>{{ page }} / {{ pages }}</span><button class="btn btn-sm" type="button" :disabled="page>=pages" @click="load(page+1)">下一页</button></div>
          </article>
          <footer class="region-foot">平台演示数据 · 已接入按活跃生命周期统计，{{ stats.reporting }} 口塘参与实时均值。区域目录来自项目江西行政区划。</footer>
        </template>
      </template>
    </div>
    <AlertDetailDrawer :alert="selectedAlert" @close="selectedAlert=null"/>
  </main>
</template>
<style scoped>
.region {
  min-height: 100dvh;
  overflow: auto;
  background:
    radial-gradient(900px 500px at 92% -8%, rgba(255, 225, 165, 0.34), transparent 70%),
    linear-gradient(180deg, var(--sky-50) 0%, var(--sky-100) 100%);
  color: var(--ink);
  font-size: 14px;
}

.wrap { max-width: 1440px; margin: auto; padding: 24px 28px 52px; }

.topbar, .topbar-left, .panel-head, .pond-toolbar, .pager {
  display: flex;
  align-items: center;
  gap: 12px;
}

.topbar { justify-content: space-between; margin-bottom: 16px; min-height: 38px; }
.topbar-left { min-width: 0; flex-wrap: wrap; }
.brand-mark { display: grid; place-items: center; width: 27px; height: 27px; border-radius: 9px; background: linear-gradient(135deg, var(--primary), var(--teal)); color: white; font-weight: 800; box-shadow: 0 5px 12px rgba(22, 143, 219, 0.22); }
.brand-name { color: var(--primary-strong); font-size: 14px; font-weight: 700; letter-spacing: .02em; }
.topbar-divider { width: 1px; height: 20px; background: var(--border-strong); margin: 0 2px; }
.back-link, .city-link { color: var(--ink-2); font-weight: 500; transition: color .15s ease; }
.back-link:hover, .city-link:hover { color: var(--primary-strong); }
.city-link { padding-left: 12px; border-left: 1px solid var(--border-strong); }

button, input, select { font: inherit; max-width: 100%; }
button { cursor: pointer; }
button:disabled { opacity: .5; cursor: not-allowed; }
.copy-button, .btn, .input, .select { height: 36px; border-radius: var(--radius-sm); border: 1px solid var(--border-strong); background: rgba(255, 255, 255, .82); color: var(--ink-2); }
.copy-button { padding: 0 14px; white-space: nowrap; transition: all .15s ease; }
.copy-button:hover { border-color: var(--primary); color: var(--primary-strong); background: white; }
.btn { display: inline-flex; align-items: center; justify-content: center; padding: 0 14px; white-space: nowrap; transition: all .15s ease; }
.btn:hover:not(:disabled) { border-color: var(--primary); color: var(--primary-strong); background: white; }
.btn-primary { border-color: var(--primary); background: var(--primary); color: white; }
.btn-primary:hover:not(:disabled) { border-color: var(--primary-strong); background: var(--primary-strong); color: white; }
.btn-ghost { background: transparent; border-color: transparent; color: var(--primary-strong); }
.btn-sm { height: 30px; padding: 0 10px; font-size: 13px; }
.input, .select { padding: 0 11px; outline: none; box-shadow: 0 1px 3px rgba(27, 96, 142, .05); }
.input { min-width: 160px; }
.select { min-width: 138px; cursor: pointer; }
.input:focus, .select:focus { border-color: var(--primary); box-shadow: 0 0 0 3px var(--primary-soft); }

.hero { position: relative; isolation: isolate; overflow: hidden; min-height: 304px; border-radius: var(--radius-lg); color: white; box-shadow: 0 18px 42px rgba(27, 96, 142, .16); background: #315e78; }
.hero-image { position: absolute; inset: 0; z-index: -2; width: 100%; height: 100%; object-fit: cover; object-position: center 58%; transform: scale(1.012); }
.hero-overlay { position: absolute; inset: 0; z-index: -1; background: linear-gradient(90deg, rgba(9, 57, 87, .82) 0%, rgba(10, 65, 94, .52) 44%, rgba(8, 57, 84, .08) 80%), linear-gradient(0deg, rgba(5, 45, 71, .34), transparent 55%); }
.hero-content { position: relative; z-index: 1; padding: 54px clamp(28px, 5vw, 72px); }
.hero-kicker { color: rgba(236, 249, 255, .86); font-size: 13px; letter-spacing: .08em; }
h1 { margin: 12px 0 14px; font-size: clamp(40px, 5vw, 68px); line-height: 1.05; letter-spacing: .06em; font-weight: 750; text-shadow: 0 3px 18px rgba(5, 38, 60, .28); }
.hero-subtitle { display: flex; align-items: center; gap: 9px; margin: 0; color: rgba(242, 251, 255, .92); font-size: 15px; }
.hero-time { padding-left: 12px; border-left: 1px solid rgba(255, 255, 255, .34); color: rgba(242, 251, 255, .72); font-variant-numeric: tabular-nums; }
.live-dot, .badge-dot { width: 8px; height: 8px; border-radius: 50%; background: #58e2ba; box-shadow: 0 0 0 4px rgba(88, 226, 186, .18), 0 0 12px rgba(88, 226, 186, .65); }
.hero-badge { position: absolute; top: 22px; right: 24px; display: inline-flex; align-items: center; gap: 8px; padding: 8px 12px; border: 1px solid rgba(255, 255, 255, .38); border-radius: 999px; background: rgba(6, 57, 84, .3); color: rgba(255, 255, 255, .94); font-size: 12px; backdrop-filter: blur(10px); }
.hero-badge span:last-child { padding-left: 5px; border-left: 1px solid rgba(255, 255, 255, .3); color: rgba(255, 255, 255, .7); }
.hero-credit { position: absolute; right: 20px; bottom: 14px; color: rgba(255, 255, 255, .7); font-size: 11px; }

.state-message { margin: 16px 0; padding: 14px 16px; border: 1px solid var(--border); border-radius: var(--radius-md); background: rgba(255, 255, 255, .72); color: var(--muted); }
.error-message { color: var(--danger); border-color: rgba(230, 94, 99, .25); background: var(--danger-soft); }

.metrics { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 14px; margin: 16px 0; }
.metric-card, .panel { min-width: 0; border: 1px solid var(--border); border-radius: var(--radius-lg); background: rgba(255, 255, 255, .84); box-shadow: var(--shadow-md); backdrop-filter: blur(14px) saturate(125%); -webkit-backdrop-filter: blur(14px) saturate(125%); }
.metric-card { position: relative; overflow: hidden; padding: 17px 18px; }
.metric-card::before { content: ''; position: absolute; inset: 0 auto 0 0; width: 3px; background: linear-gradient(180deg, var(--primary), var(--teal)); }
.metric-card:last-child::before { background: linear-gradient(180deg, var(--warning), var(--danger)); }
.metric-label { display: block; color: var(--muted); font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.metric-value { display: block; margin-top: 8px; color: var(--ink); font-family: var(--font-mono); font-size: clamp(21px, 2.2vw, 31px); font-weight: 600; letter-spacing: -.04em; line-height: 1.1; }
.metric-card:last-child .metric-value { color: var(--warning); }

.panels { display: grid; grid-template-columns: minmax(0, 1.32fr) minmax(330px, .9fr); gap: 16px; margin: 16px 0; }
.panel { padding: 20px; }
.panel-head { justify-content: space-between; margin-bottom: 10px; }
.panel-head > div { min-width: 0; }
.section-kicker { display: block; margin-bottom: 3px; color: var(--primary); font-size: 11px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; }
h2 { margin: 0; color: var(--ink); font-size: 18px; line-height: 1.35; }
.panel-note { color: var(--muted); font-size: 12px; }
.empty { padding: 26px 8px; color: var(--muted); text-align: center; }
.alerts-panel { display: flex; flex-direction: column; }
.alert-count { padding: 4px 9px; border-radius: 999px; background: var(--primary-soft); color: var(--primary-strong); font-size: 12px; }
.alert-summary { display: flex; gap: 14px; padding: 9px 0 10px; border-bottom: 1px solid var(--border); color: var(--ink-2); font-size: 13px; }
.alert-summary span[data-tone='danger'] { color: var(--danger); }
.alert-summary span[data-tone='warning'] { color: var(--warning); }
.alert-summary span[data-tone='info'] { color: var(--info); }
.notice { display: flex; align-items: center; justify-content: space-between; width: 100%; gap: 12px; padding: 13px 0; border: none; border-bottom: 1px solid var(--border); background: transparent; color: var(--ink-2); text-align: left; }
.notice:last-child { border-bottom: none; }
.notice:hover { color: var(--primary-strong); }
.notice b { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
.notice span { flex: 0 0 auto; color: var(--muted); font-size: 13px; }
.notice i { font-style: normal; color: var(--primary); font-size: 18px; vertical-align: -1px; }

.counties { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin-top: 14px; }
.counties a { padding: 14px 15px; border: 1px solid var(--border); border-radius: var(--radius-md); background: rgba(245, 251, 255, .7); transition: all .15s ease; }
.counties a:hover { border-color: var(--primary); background: white; box-shadow: var(--shadow-sm); transform: translateY(-1px); }
.county-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; color: var(--ink); }
.county-row span { color: var(--primary); font-size: 18px; }
.counties small { display: block; margin-top: 7px; color: var(--muted); font-size: 12px; }

.ponds-panel { padding-bottom: 8px; }
.pond-toolbar { justify-content: space-between; align-items: flex-end; gap: 16px; margin-bottom: 12px; }
.pond-filters { display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-wrap: wrap; }
.pond { display: grid; grid-template-columns: 2fr 1.3fr .75fr auto; align-items: center; gap: 12px; padding: 13px 0; border-top: 1px solid var(--border); color: var(--ink-2); }
.pond b { color: var(--ink); font-weight: 600; }
.pond span { color: var(--muted); font-size: 13px; }
.pond button { justify-self: end; height: 30px; padding: 0 11px; border: 1px solid var(--border-strong); border-radius: var(--radius-sm); background: var(--surface); color: var(--primary-strong); }
.pond button:hover { border-color: var(--primary); background: var(--primary-soft); }
.pager { justify-content: flex-end; padding: 14px 0 4px; color: var(--muted); font-size: 13px; }
.region-foot { margin-top: 17px; color: var(--muted); font-size: 12px; text-align: center; }

@media (max-width: 1120px) {
  .metrics { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .panels { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 680px) {
  .wrap { padding: 18px 16px 40px; }
  .topbar { align-items: flex-start; }
  .brand-name, .topbar-divider { display: none; }
  .topbar-left { gap: 9px; }
  .hero { min-height: 250px; }
  .hero-content { padding: 58px 25px 36px; }
  .hero-badge { top: 15px; right: 15px; }
  .hero-credit { right: 14px; bottom: 10px; }
  .metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .metric-card { padding: 14px 15px; }
  .panel { padding: 16px; }
  .pond-toolbar { display: block; }
  .pond-filters { justify-content: flex-start; margin-top: 12px; }
  .pond { grid-template-columns: 1fr auto; gap: 7px 12px; }
  .pond span:nth-of-type(1) { grid-column: 1; }
  .pond span:nth-of-type(2) { grid-column: 2; grid-row: 1 / span 2; align-self: center; }
  .pond button { grid-column: 1; justify-self: start; }
}
@media (max-width: 420px) {
  .hero-subtitle { flex-wrap: wrap; }
  .hero-time { border-left: none; padding-left: 0; width: 100%; }
  .hero-badge span:last-child { display: none; }
  .copy-button { padding: 0 10px; }
  .notice { align-items: flex-start; flex-direction: column; gap: 3px; }
  .notice span { font-size: 12px; }
  .input { min-width: 0; flex: 1 1 140px; }
}
</style>

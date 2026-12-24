<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import dayjs from 'dayjs'
import { allRegionFeatures } from '@/assets/geo'
import { mapStat, regionFor } from '@/utils/regionOverview'
import { adminApi } from '@/api/admin'
import type { AdminPond, Alert, RegionOverview } from '@/api/types'
import RegionLandscape from '@/components/screen/RegionLandscape.vue'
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
  grid: { left: 36, top: 16, bottom: 28, right: 18 },
  tooltip: { trigger: 'axis' },
  xAxis: { type: 'category', boundaryGap: false, axisLabel: { color: '#b7dcec', hideOverlap: true },
    data: data.value?.trend.map(p => trendId.value ? dayjs(p.time).format('MM/DD HH:mm') : dayjs(p.time).format('HH:mm') + ' · ' + p.count + '塘') },
  yAxis: { type: 'value', scale: true, splitNumber: 4, axisLabel: { color: '#b7dcec' }, splitLine: { lineStyle: { color: '#ffffff18' } } },
  series: [{ name: '溶氧 mg/L', type: 'line', showSymbol: false, color: '#42dfd0', areaStyle: { opacity: .14 },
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
      <nav>
        <RouterLink :to="{path:'/screen', query:{city: scope?.city.adcode}}">‹ 返回运营地图</RouterLink>
        <RouterLink v-if="scope?.district" :to="'/screen/region/' + scope.city.adcode">{{ scope.city.name }}总览</RouterLink>
        <button @click="copy">{{ copyText }}</button>
      </nav>
      <h2 v-if="!scope">未找到该行政区，请从江西省地图重新选择。</h2>
      <template v-else>
        <header>
          <RegionLandscape :code="scope.place.adcode" />
          <div><small>江西省　/　{{ scope.district ? scope.city.name : '设区市' }}　·　{{ scope.place.adcode }}</small>
          <h1>{{ scope.place.name }}</h1>
          <p>{{ scope.district ? '县域养殖监测' : districts.length + ' 个县区 · 养殖运行概览' }}　{{ data ? dayjs(data.asOf).format('MM-DD HH:mm') : '' }}</p></div>
          <small class="credit">原创程序插画 · 非实景</small>
        </header>
        <p v-if="error" role="alert">{{ error }} <button @click="load(page)">重试</button></p>
        <p v-else-if="!stats">正在汇总塘口数据…</p>
        <template v-if="stats && data">
          <section class="metrics">
            <article v-for="[label,value] in [['已接入 / 口',stats.approved],['水面 / 亩',stats.areaMu.toFixed(1)],['平均溶氧 / mg/L',stats.avgDo?.toFixed(2) ?? '—'],['增氧运行 / 台',stats.running],['待审 / 条',stats.pendingCreate+stats.pendingDispose],['待确认 / 条',stats.urgent+stats.warn+stats.info]]" :key="label">
              {{ label }}<strong>{{ value }}</strong>
            </article>
          </section>
          <div class="panels">
            <article ref="trendPanel">
              <div class="row"><h2>溶氧变化</h2>
                <select v-if="scope.district" aria-label="趋势塘口" v-model="trendId" @change="load(page)">
                  <option :value="undefined">区域均值</option><option v-for="p in data.options" :key="p.pondId" :value="p.pondId">{{ p.pondName }}</option>
                </select>
              </div>
              <EChart v-if="data.trend.length" :option="chart" height="190px"/><p v-else>暂无采样</p>
              <small>{{ trendId ? '单塘最近 120 个采样点' : '近 24 小时 · 每 2 小时取各塘末次读数等权平均，标注时段终点和参与塘数' }}</small>
            </article>
            <article><h2>待确认预警</h2>
              <p>紧急 {{ stats.urgent }}　警告 {{ stats.warn }}　提示 {{ stats.info }}</p>
              <p v-if="!alerts.length">当前区域暂无待确认预警</p>
              <button v-for="a in alerts" :key="a.id" class="row notice" @click="selectedAlert=a"><b>{{ a.pondName }}</b><span>{{ a.alertTypeDesc }} · {{ dayjs(a.pondTime).format('HH:mm') }} ›</span></button>
            </article>
          </div>
          <article v-if="!scope.district"><h2>下辖县区</h2><section class="counties">
            <RouterLink v-for="c in districts" :key="c.adcode" :to="'/screen/region/' + c.adcode">
              <div class="row"><b>{{ c.name }}</b><span>↗</span></div><small>{{ c.approved }} 口塘　·　{{ c.warnings }} 条待确认</small>
            </RouterLink>
          </section></article>
          <article v-else>
            <form class="row" @submit.prevent="load()"><h2>已接入塘口</h2><input v-model="keyword" aria-label="搜索塘口" placeholder="塘口关键词"/><select aria-label="状态" v-model="status" @change="load()"><option value="">全部状态</option><option>在养</option><option>停养</option></select><button>查询</button></form>
            <p v-if="!ponds.length">没有符合条件的塘口</p>
            <div class="pond" v-for="p in ponds" :key="p.id"><b>{{ p.pondName }}</b><span>{{ p.species || '—' }} · {{ p.areaMu ?? '—' }} 亩</span><span>{{ p.status }}</span><button @click="showTrend(p.id)">查看曲线 ↑</button></div>
            <div class="row" v-if="pages>1"><button :disabled="page===1" @click="load(page-1)">上一页</button>{{ page }} / {{ pages }}<button :disabled="page>=pages" @click="load(page+1)">下一页</button></div>
          </article>
          <footer>平台演示数据 · 已接入按活跃生命周期统计，{{ stats.reporting }} 口塘参与实时均值。区域目录来自项目江西行政区划。</footer>
        </template>
      </template>
    </div>
    <AlertDetailDrawer :alert="selectedAlert" @close="selectedAlert=null"/>
  </main>
</template>
<style scoped>
.region { height:100dvh; overflow:auto; background:radial-gradient(ellipse at top right,#164b67,#05162a 68%); color:#c2ddec; font-size:14px }
.wrap { max-width:1240px; margin:auto; padding:22px 4vw 46px; box-sizing:content-box }
nav,.row { display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap }
nav { margin-bottom:18px }
a,button { text-decoration:none; color:#71e6e1; cursor:pointer }
button,input,select { color:inherit; border:1px solid #78c4dd55; background:#0b2941; padding:9px 14px; border-radius:9px; max-width:100% }
button:hover,a:hover { color:white; border-color:currentColor }
button:disabled { opacity:.4 }
header { isolation:isolate; overflow:hidden; position:relative; border-radius:20px; padding:42px 4%; color:white; background:#0b2941 }
header svg { position:absolute; inset:0; width:100%; height:100%; z-index:-1 }
.credit { position:absolute; right:14px; bottom:10px; text-shadow:0 1px 5px #000 }
h1 { margin:10px 0; font-size:clamp(34px,4vw,56px); letter-spacing:.08em }
h2 { font-size:17px; color:white; margin:4px 0 14px }
article,.counties a { background:#10345199; border:1px solid #7ec6ed33; border-radius:15px; padding:18px; min-width:0 }
.metrics,.panels,.counties { display:grid; gap:12px; margin:16px 0; grid-template-columns:repeat(6,1fr) }
strong { display:block; font-size:clamp(20px,2.2vw,34px); color:white; margin-top:6px }
.metrics article:last-child strong { color:#ffbd76 }
.panels { grid-template-columns:1.35fr 1fr }
.counties { grid-template-columns:repeat(auto-fit,minmax(168px,1fr)) }
.counties small { display:block; margin-top:9px; color:#bad8ec }
.notice { width:100%; background:transparent; border:none; border-radius:0; text-align:left }
.notice,.pond { border-top:1px solid #ffffff20; padding:12px 0 }
.pond { display:grid; grid-template-columns:2fr 1.3fr .7fr auto; align-items:center; gap:10px }
footer { margin-top:18px; font-size:12px }
@media (max-width:900px){.metrics { grid-template-columns:repeat(3,1fr) }.panels { grid-template-columns:1fr }}
@media (max-width:580px){.metrics,.pond { grid-template-columns:repeat(2,1fr) }header { text-shadow:0 1px 6px #06263f }header svg { opacity:.55 }}
</style>

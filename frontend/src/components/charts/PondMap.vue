<script setup lang="ts">
import { computed } from 'vue'
import type { EChartsOption } from 'echarts'
import { registerMap } from '@/plugins/echarts'
import EChart from '@/components/base/EChart.vue'
import jiangxiGeo from '@/assets/geo/jiangxi.json'
import nanchangGeo from '@/assets/geo/nanchang.json'

export interface PondPin {
  id: number
  name: string
  /** 当前溶氧；注意不要叫 value —— ECharts 用 value 存经纬度坐标 */
  do: number
  level: 'good' | 'warn' | 'bad'
  aerator: boolean
  areaMu: number | null
  species: string | null
  status: string | null
}

const props = withDefaults(
  defineProps<{
    pins: PondPin[]
    mode?: 'city' | 'province'
    height?: string
  }>(),
  { mode: 'city', height: '100%' },
)

/**
 * 数据库里没有经纬度字段，这里按区县锚点做确定性摊位：
 * 同一口塘每次刷新落点一致，不会跳来跳去。位置上标注「示意」，
 * 不冒充真实定位——旧版大屏同样是按百分比摊在经纬框里的示意位置。
 * 锚点顺序刻意把远郊区排在前面，塘口少的时候也不会挤成一坨。
 */
const ANCHORS = [
  { name: '南昌县', coord: [115.944, 28.545] },
  { name: '安义县', coord: [115.548, 28.845] },
  { name: '进贤县', coord: [116.241, 28.377] },
  { name: '新建区', coord: [115.815, 28.692] },
  { name: '青山湖区', coord: [115.962, 28.682] },
  { name: '东湖区', coord: [115.894, 28.683] },
  { name: '青云谱区', coord: [115.925, 28.621] },
  { name: '西湖区', coord: [115.868, 28.652] },
]

const colorOf = {
  good: '#2fd0bb',
  warn: '#e8b23a',
  bad: '#e2665b',
}

let registered = false
function ensureMaps() {
  if (registered) return
  registerMap('jiangxi', jiangxiGeo as never)
  registerMap('nanchang', nanchangGeo as never)
  registered = true
}
ensureMaps()

const points = computed(() =>
  props.pins.map((pin) => {
    // 用塘口 id 选锚点，保证排序变化时标记不会换位置
    const anchor = ANCHORS[(Math.abs(pin.id) - 1) % ANCHORS.length]
    const jitter = (((pin.id * 37) % 11) - 5) / 600
    return {
      ...pin,
      district: anchor.name,
      value: [anchor.coord[0] + jitter, anchor.coord[1] - jitter] as [number, number],
      itemStyle: { color: colorOf[pin.level] },
      symbolSize: Math.min(26, 12 + Math.sqrt(pin.areaMu ?? 4) * 2.2),
    }
  }),
)

const option = computed<EChartsOption>(() => ({
  backgroundColor: 'transparent',
  tooltip: {
    trigger: 'item',
    backgroundColor: 'rgba(8,22,30,0.94)',
    borderColor: 'rgba(47,208,187,0.35)',
    textStyle: { color: '#dff3f1', fontSize: 11.5 },
    formatter: (params: unknown) => {
      const item = params as { data?: (typeof points.value)[number] }
      const data = item.data
      if (!data) return ''
      const unit = data.areaMu ? `${data.areaMu} 亩` : '面积未填'
      return [
        `<b>${data.name}</b>　${data.status ?? ''}`,
        `溶氧 ${data.do.toFixed(2)} mg/L${data.aerator ? '　增氧中' : ''}`,
        `${unit} · ${data.species ?? '品种未填'}`,
        `位置示意：${data.district}附近`,
      ].join('<br/>')
    },
  },
  geo: {
    map: props.mode === 'city' ? 'nanchang' : 'jiangxi',
    roam: true,
    zoom: 1.02,
    layoutCenter: ['50%', '52%'],
    layoutSize: props.mode === 'city' ? '118%' : '108%',
    itemStyle: {
      areaColor: 'rgba(12,42,56,0.92)',
      borderColor: 'rgba(47,208,187,0.55)',
      borderWidth: 1,
      shadowColor: 'rgba(47,208,187,0.45)',
      shadowBlur: 14,
    },
    emphasis: {
      itemStyle: { areaColor: 'rgba(20,72,86,0.95)' },
      label: { color: '#fff' },
    },
    label: {
      show: true,
      color: 'rgba(223,243,241,0.62)',
      fontSize: 10,
    },
  },
  series: [
    {
      type: 'effectScatter',
      coordinateSystem: 'geo',
      rippleEffect: { scale: 2.8, brushType: 'stroke' },
      showEffectOn: 'render',
      data: points.value,
      label: {
        // 塘口不多时常显名称；省级视图下点会挤在南昌，只保留悬停提示
        show: props.mode === 'city' && points.value.length <= 4,
        position: 'right',
        distance: 6,
        color: '#dff3f1',
        fontSize: 10.5,
        formatter: (params: unknown) => (params as { data: { name: string } }).data.name,
      },
      emphasis: { label: { show: true } },
      zlevel: 2,
    },
  ],
}))
</script>

<template>
  <EChart :option="option" :height="height" />
</template>

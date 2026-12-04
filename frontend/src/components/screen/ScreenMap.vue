<script setup lang="ts">
/**
 * 省/市/县三级地图：用多层错位的 map series 伪造厚度，整体再做一次轻微俯视变换，
 * 得到参考稿那种"悬浮蓝色板块"的观感。悬停数据由父级渲染，避免被 3D 变换拉伸。
 */
import { computed, ref, watch } from 'vue'
import type { EChartsOption } from 'echarts'
import { registerMap } from '@/plugins/echarts'
import EChart from '@/components/base/EChart.vue'
import type { GeoCollection } from '@/assets/geo'
import type { RegionStat } from '@/utils/screenRegions'

const props = withDefaults(
  defineProps<{
    geo: GeoCollection
    mapName: string
    stats: RegionStat[]
    selectedCode?: string | null
  }>(),
  { selectedCode: null },
)

const emit = defineEmits<{
  (event: 'select', stat: RegionStat): void
  (event: 'hover', payload: { stat: RegionStat; x: number; y: number } | null): void
}>()

const chartRef = ref<InstanceType<typeof EChart> | null>(null)
const hovered = ref<RegionStat | null>(null)
const pointer = ref({ x: 0, y: 0 })

watch(
  () => [props.mapName, props.geo] as const,
  ([mapName, geo]) => registerMap(mapName, geo as never),
  { immediate: true },
)

/** 综合活跃度：鱼塘数 + 待办 + 预警，保证 0 值区域也有可读底色 */
const maxScore = computed(() =>
  Math.max(1, ...props.stats.map((s) => s.approved * 2 + s.pending + s.warnings * 0.6)),
)

function scoreOf(stat: RegionStat) {
  return stat.approved * 2 + stat.pending + stat.warnings * 0.6
}

function fillOf(stat: RegionStat) {
  const t = Math.min(1, scoreOf(stat) / maxScore.value)
  const hue = 166 - t * 24
  const light = 22 + t * 15
  return {
    type: 'linear' as const,
    x: 0,
    y: 0,
    x2: 0.8,
    y2: 1,
    colorStops: [
      { offset: 0, color: `hsla(${hue + 8}, 82%, ${light + 12}%, 0.94)` },
      { offset: 0.55, color: `hsla(${hue}, 76%, ${light}%, 0.92)` },
      { offset: 1, color: `hsla(${hue - 10}, 78%, ${Math.max(12, light - 7)}%, 0.9)` },
    ],
  }
}

const option = computed<EChartsOption>(() => {
  const base = {
    type: 'map' as const,
    map: props.mapName,
    roam: false,
    silent: true,
    layoutCenter: ['50%', '50%'] as [string, string],
    layoutSize: '112%',
    label: { show: false },
    emphasis: { disabled: true },
  }

  const top = {
    ...base,
    silent: false,
    z: 20,
    layoutSize: '112%',
    label: {
      show: true,
      color: '#f1ffff',
      fontSize: 15,
      lineHeight: 18,
      textBorderColor: 'rgba(4, 18, 34, 0.85)',
      textBorderWidth: 2,
      formatter: (params: unknown) => {
        const item = params as { name?: string; data?: RegionStat | null }
        if (!item.data) return String(item.name ?? '')
        const score = item.data.approved * 2 + item.data.pending + item.data.warnings * 0.6
        return score > 0
          ? `{n|${item.name}}\n{v|${item.data.approved}}`
          : `{n|${item.name}}`
      },
      rich: {
        n: { fontSize: 15, color: '#f1ffff', fontWeight: 700 },
        v: { fontSize: 18, color: '#b8ffd8', fontWeight: 700 },
      },
    },
    itemStyle: {
      borderColor: 'rgba(124, 255, 235, 0.8)',
      borderWidth: 1,
      shadowColor: 'rgba(0, 35, 30, 0.72)',
      shadowBlur: 10,
      shadowOffsetX: 2,
      shadowOffsetY: 5,
    },
    emphasis: {
      label: { color: '#ffffff' },
      itemStyle: {
        areaColor: 'rgba(84, 255, 202, 0.96)',
        borderColor: '#ffffff',
        borderWidth: 1.6,
      },
    },
    data: props.stats.map((stat) => ({
      ...stat,
      value: stat.approved,
      itemStyle: {
        areaColor: stat.adcode === props.selectedCode ? 'rgba(76, 255, 210, 0.98)' : fillOf(stat),
        borderColor:
          stat.adcode === props.selectedCode
            ? '#ffffff'
            : stat.warnings > 0
              ? 'rgba(255, 138, 128, 0.75)'
              : 'rgba(83, 235, 214, 0.6)',
        borderWidth: stat.adcode === props.selectedCode ? 1.8 : 1,
      },
    })),
  }

  return { backgroundColor: 'transparent', series: [top] }
})

let ready = false
watch(
  () => chartRef.value?.chart,
  (chart) => {
    if (!chart || ready) return
    ready = true
    chart.on('mouseover', (params) => {
      const stat = (params as { data?: RegionStat }).data
      if (!stat) return
      hovered.value = stat
      emit('hover', { stat, ...pointer.value })
    })
    chart.on('globalout', () => {
      hovered.value = null
      emit('hover', null)
    })
    chart.on('click', (params) => {
      const stat = (params as { data?: RegionStat }).data
      if (stat) emit('select', stat)
    })
  },
  { immediate: true },
)

function onMove(event: MouseEvent) {
  pointer.value = { x: event.clientX, y: event.clientY }
  if (hovered.value) emit('hover', { stat: hovered.value, x: event.clientX, y: event.clientY })
}
</script>

<template>
  <div class="screen-map" @mousemove="onMove" @mouseleave="emit('hover', null)">
    <div class="map-stage">
      <EChart ref="chartRef" :option="option" height="100%" />
    </div>
    <div class="map-glow" />
  </div>
</template>

<style scoped>
.screen-map {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
}

/* 俯视角度：整体轻微后仰 + 微旋转，产生厚度透视 */
.map-stage {
  position: absolute;
  inset: 1% 1% 0;
  filter:
    drop-shadow(0 10px 0 rgba(13, 123, 157, 0.95))
    drop-shadow(0 20px 0 rgba(7, 76, 124, 0.95))
    drop-shadow(0 32px 0 rgba(3, 39, 72, 0.95))
    drop-shadow(0 46px 34px rgba(0, 0, 0, 0.58));
  transform: perspective(1500px) rotateX(26deg) rotateZ(-1.2deg);
  transform-origin: 50% 62%;
}

.map-glow {
  position: absolute;
  left: 50%;
  top: 58%;
  width: 62%;
  height: 26%;
  transform: translate(-50%, -50%);
  background: radial-gradient(ellipse at center, rgba(53, 214, 255, 0.22), transparent 68%);
  filter: blur(14px);
  pointer-events: none;
}
</style>

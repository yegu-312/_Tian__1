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
  const light = 30 + t * 30
  const alpha = 0.72 + t * 0.24
  return `hsla(${204 - t * 16}, 90%, ${light}%, ${alpha})`
}

const option = computed<EChartsOption>(() => {
  const base = {
    type: 'map' as const,
    map: props.mapName,
    roam: false,
    silent: true,
    layoutCenter: ['50%', '48%'] as [string, string],
    layoutSize: '96%',
    label: { show: false },
    emphasis: { disabled: true },
  }

  const top = {
    ...base,
    silent: false,
    z: 20,
    layoutSize: '96%',
    label: {
      show: true,
      color: '#eaf9ff',
      fontSize: 12,
      lineHeight: 15,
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
        n: { fontSize: 12, color: '#eaf9ff' },
        v: { fontSize: 13, color: '#8ff0ff', fontWeight: 600 },
      },
    },
    itemStyle: {
      borderColor: 'rgba(150, 232, 255, 0.75)',
      borderWidth: 1,
      shadowColor: 'rgba(53, 214, 255, 0.45)',
      shadowBlur: 14,
      shadowOffsetY: 4,
    },
    emphasis: {
      label: { color: '#ffffff' },
      itemStyle: {
        areaColor: 'rgba(90, 226, 255, 0.95)',
        borderColor: '#ffffff',
        borderWidth: 1.6,
      },
    },
    data: props.stats.map((stat) => ({
      ...stat,
      value: stat.approved,
      itemStyle: {
        areaColor:
          stat.adcode === props.selectedCode ? 'rgba(130, 236, 255, 0.95)' : fillOf(stat),
        borderColor:
          stat.adcode === props.selectedCode
            ? '#ffffff'
            : stat.warnings > 0
              ? 'rgba(255, 138, 128, 0.75)'
              : 'rgba(110, 208, 255, 0.5)',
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
    drop-shadow(0 6px 0 rgba(18, 96, 158, 0.95))
    drop-shadow(0 12px 0 rgba(12, 66, 116, 0.95))
    drop-shadow(0 19px 0 rgba(7, 38, 70, 0.95))
    drop-shadow(0 30px 26px rgba(0, 0, 0, 0.5));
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

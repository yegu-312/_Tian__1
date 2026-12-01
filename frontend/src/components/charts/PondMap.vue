<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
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
    height?: string
  }>(),
  { selectedCode: null, height: '100%' },
)

const emit = defineEmits<{
  (event: 'select', stat: RegionStat): void
}>()

const chartRef = ref<InstanceType<typeof EChart> | null>(null)

watch(
  () => [props.mapName, props.geo] as const,
  ([mapName, geo]) => registerMap(mapName, geo as never),
  { immediate: true },
)

const maxApproved = computed(() => Math.max(1, ...props.stats.map((stat) => stat.approved)))

const mapData = computed(() =>
  props.stats.map((stat) => {
    const intensity = stat.approved / maxApproved.value
    return {
      ...stat,
      value: stat.approved,
      selected: stat.adcode === props.selectedCode,
      itemStyle: {
        areaColor: `rgba(47,208,187,${0.16 + intensity * 0.5})`,
        borderColor: stat.warnings ? '#ff7b72' : 'rgba(89,224,205,0.62)',
        borderWidth: stat.warnings ? 1.8 : 1,
      },
    }
  }),
)

const option = computed<EChartsOption>(() => ({
  backgroundColor: 'transparent',
  tooltip: {
    trigger: 'item',
    backgroundColor: 'rgba(6,22,29,0.96)',
    borderColor: 'rgba(47,208,187,0.4)',
    padding: [10, 14],
    textStyle: { color: '#dff3f1', fontSize: 12 },
    formatter: (params: unknown) => {
      const stat = (params as { data?: RegionStat }).data
      if (!stat) return ''
      return [
        `<b>${stat.name}</b>`,
        `<span style="color:#7ce8d6">已获批</span>　${stat.approved} 口`,
        `<span style="color:#f0c76a">待办事件</span>　${stat.pending} 条`,
        `<span style="color:#ff9a90">预警</span>　${stat.warnings} 条`,
      ].join('<br/>')
    },
  },
  series: [
    {
      type: 'map',
      map: props.mapName,
      roam: true,
      zoom: 1.04,
      layoutCenter: ['50%', '52%'],
      layoutSize: '116%',
      selectedMode: true,
      label: {
        show: true,
        color: 'rgba(232,250,247,0.82)',
        fontSize: 11,
      },
      itemStyle: {
        areaColor: 'rgba(18,58,70,0.92)',
        borderColor: 'rgba(89,224,205,0.62)',
        borderWidth: 1,
        shadowColor: 'rgba(47,208,187,0.32)',
        shadowBlur: 16,
      },
      emphasis: {
        label: { color: '#ffffff', fontSize: 12 },
        itemStyle: { areaColor: 'rgba(47,208,187,0.42)', borderColor: '#a6fff0' },
      },
      select: {
        label: { color: '#ffffff' },
        itemStyle: { areaColor: 'rgba(47,208,187,0.5)', borderColor: '#ffffff', borderWidth: 2 },
      },
      data: mapData.value,
    },
  ],
}))

function handleClick(params: unknown) {
  const stat = (params as { data?: RegionStat }).data
  if (stat) emit('select', stat)
}

onMounted(() => chartRef.value?.chart?.on('click', handleClick))
onBeforeUnmount(() => chartRef.value?.chart?.off('click', handleClick))
</script>

<template>
  <EChart ref="chartRef" :option="option" :height="height" />
</template>

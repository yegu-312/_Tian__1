<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import type { EChartsOption } from 'echarts'
import { init, type ECharts } from '@/plugins/echarts'

const props = withDefaults(
  defineProps<{
    option: EChartsOption
    height?: string
    /** 数据变化时是否清空旧配置，默认合并 */
    notMerge?: boolean
  }>(),
  { height: '320px', notMerge: false },
)

const host = ref<HTMLDivElement | null>(null)
const chart = shallowRef<ECharts | null>(null)
let observer: ResizeObserver | null = null

function render() {
  if (!chart.value) return
  chart.value.setOption(props.option, props.notMerge)
}

onMounted(() => {
  if (!host.value) return
  chart.value = init(host.value, undefined, { renderer: 'canvas' })
  render()
  observer = new ResizeObserver(() => chart.value?.resize())
  observer.observe(host.value)
})

onBeforeUnmount(() => {
  observer?.disconnect()
  observer = null
  chart.value?.dispose()
  chart.value = null
})

watch(() => props.option, render, { deep: true })

defineExpose({ chart })
</script>

<template>
  <div ref="host" class="echart-host" :style="{ height }" />
</template>

<style scoped>
.echart-host {
  width: 100%;
}
</style>

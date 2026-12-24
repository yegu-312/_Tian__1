<script setup lang="ts">
/**
 * 数据大屏三维地图：真实 GeoJSON 轮廓 + 真实高程山体 + 省市县三级下钻。
 * Three.js 只负责画布，城市标签用 HTML 叠加，保证文字清晰且可点击。
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { loadJiangxiDem, type DemGrid, type GeoCollection } from '@/assets/geo'
import type { RegionStat } from '@/utils/screenRegions'
import { ScreenMapScene, type MapLabelAnchor, type MapLevel } from './mapScene'

interface Props {
  geo: GeoCollection
  mapName: string
  stats: RegionStat[]
  selectedCode?: string | null
  level?: MapLevel
}

const props = withDefaults(defineProps<Props>(), {
  selectedCode: null,
  level: 'province',
})

const emit = defineEmits<{
  (event: 'select', stat: RegionStat): void
  (event: 'hover', payload: { stat: RegionStat; x: number; y: number } | null): void
  (event: 'blank'): void
  (event: 'scale', kmPerPixel: number): void
}>()

interface PlacedLabel extends MapLabelAnchor {
  left: number
  top: number
}

interface Rect {
  left: number
  top: number
  right: number
  bottom: number
}

const stageEl = ref<HTMLElement | null>(null)
const labels = ref<PlacedLabel[]>([])
const errorMessage = ref('')

let scene: ScreenMapScene | null = null
let observer: ResizeObserver | null = null
let dem: DemGrid | null = null

function overlaps(a: Rect, b: Rect) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
}

function layoutLabels(raw: MapLabelAnchor[], compact: boolean, width: number, height: number) {
  const charWidth = compact ? 12.5 : 15.5
  const labelHeight = compact ? 30 : 38
  const offsets: Array<[number, number]> = compact
    ? [[0, 0], [0, -17], [0, 17], [25, 0], [-25, 0], [0, -32], [0, 32], [27, 17], [-27, 17]]
    : [[0, 0], [0, -22], [0, 22], [34, 0], [-34, 0], [0, -42], [0, 42]]

  const occupied: Rect[] = [
    { left: 0, top: 0, right: Math.min(width * 0.4, 270), bottom: 52 },
    { left: 0, top: height - 42, right: width, bottom: height },
  ]

  const placed: PlacedLabel[] = []
  const ordered = [...raw].sort((a, b) => b.stat.approved - a.stat.approved)

  for (const item of ordered) {
    const labelWidth = Math.max(item.name.length * charWidth, 34)
    for (const [offsetX, offsetY] of offsets) {
      const left = item.x + offsetX
      const top = item.y + offsetY
      const rect: Rect = {
        left: left - labelWidth / 2,
        top: top - labelHeight / 2,
        right: left + labelWidth / 2,
        bottom: top + labelHeight / 2,
      }
      if (rect.left < 2 || rect.right > width - 2 || rect.top < 2 || rect.bottom > height - 2) continue
      if (occupied.some((area) => overlaps(area, rect))) continue
      occupied.push(rect)
      placed.push({ ...item, left, top })
      break
    }
  }

  return placed
}

function refreshLabels() {
  const element = stageEl.value
  if (!scene || !element) return
  const width = element.clientWidth
  const height = element.clientHeight
  if (!width || !height) return
  labels.value = layoutLabels(scene.getLabels(), props.level === 'city', width, height)
}

function emitScale() {
  const kmPerPixel = scene?.kmPerPixel()
  if (kmPerPixel) emit('scale', kmPerPixel)
}

function flyTo(code: string) {
  scene?.setHover(null)
  emit('hover', null)
  return scene?.flyToRegion(code, () => {
    refreshLabels()
    emitScale()
  }) ?? Promise.resolve(false)
}

defineExpose({ flyTo })

async function rebuild() {
  if (!scene) return
  if (!dem) {
    try {
      dem = await loadJiangxiDem()
    } catch (error) {
      console.error('地形高程数据加载失败', error)
      errorMessage.value = '地形高程数据加载失败，请刷新页面重试'
      return
    }
  }
  if (!scene) return
  scene.setStats(props.stats)
  scene.setData(props.geo, props.mapName, props.level, dem)
  scene.setSelected(props.selectedCode)
  refreshLabels()
  emitScale()
}

function onPointerMove(event: MouseEvent) {
  if (!scene) return
  const stat = scene.pick(event.clientX, event.clientY)
  scene.setHover(stat?.adcode ?? null)
  emit('hover', stat ? { stat, x: event.clientX, y: event.clientY } : null)
}

function onPointerLeave() {
  scene?.setHover(null)
  emit('hover', null)
}

function onClick(event: MouseEvent) {
  if (!scene) return
  const stat = scene.pick(event.clientX, event.clientY)
  if (stat) emit('select', stat)
  else emit('blank')
}

function onLabelEnter(event: MouseEvent, label: PlacedLabel) {
  scene?.setHover(label.adcode)
  emit('hover', { stat: label.stat, x: event.clientX, y: event.clientY })
}

function onLabelLeave() {
  scene?.setHover(null)
  emit('hover', null)
}

onMounted(() => {
  const element = stageEl.value
  if (!element) return

  try {
    scene = new ScreenMapScene(element)
  } catch (error) {
    console.error('三维地图初始化失败', error)
    errorMessage.value = '当前浏览器无法启用 WebGL，三维地图暂不可用'
    return
  }

  void rebuild()
  observer = new ResizeObserver(() => {
    if (!scene) return
    scene.resize(element.clientWidth, element.clientHeight)
    refreshLabels()
    emitScale()
  })
  observer.observe(element)
})

watch(
  () => [props.geo, props.mapName] as const,
  () => void rebuild(),
)

watch(
  () => props.stats,
  (stats) => {
    scene?.setStats(stats)
    refreshLabels()
  },
)

watch(
  () => props.selectedCode,
  (code) => scene?.setSelected(code ?? null),
)

onBeforeUnmount(() => {
  observer?.disconnect()
  scene?.dispose()
  scene = null
})
</script>

<template>
  <div class="screen-map" @mousemove="onPointerMove" @mouseleave="onPointerLeave" @click="onClick">
    <div ref="stageEl" class="map-canvas" />

    <div class="map-labels">
      <button
        v-for="label in labels"
        :key="label.adcode"
        type="button"
        class="map-label"
        :class="{ 'is-compact': level === 'city', 'is-selected': selectedCode === label.adcode }"
        :style="{ left: `${label.left}px`, top: `${label.top}px` }"
        @mouseenter="onLabelEnter($event, label)"
        @mousemove.stop
        @mouseleave="onLabelLeave"
        @click.stop="emit('select', label.stat)"
      >
        <span class="label-name">{{ label.name }}</span>
        <span class="label-value">{{ label.stat.approved }}</span>
      </button>
    </div>

    <div v-if="errorMessage" class="map-error">{{ errorMessage }}</div>
  </div>
</template>

<style scoped>
.screen-map {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
}

.map-canvas {
  position: absolute;
  inset: 0;
}

.map-canvas :deep(canvas) {
  display: block;
  width: 100%;
  height: 100%;
}

.map-labels {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.map-label {
  position: absolute;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
  padding: 2px 4px;
  border: 0;
  background: transparent;
  color: #f2ffff;
  font-family: inherit;
  line-height: 1.15;
  white-space: nowrap;
  cursor: pointer;
  pointer-events: auto;
  transform: translate(-50%, -50%);
  transition: filter 0.2s ease;
}

.label-name {
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-shadow: 0 0 8px rgba(0, 28, 48, 0.95), 0 1px 3px rgba(0, 0, 0, 0.9);
}

.label-value {
  color: #b9ffd9;
  font-size: 13px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 0 8px rgba(0, 40, 30, 0.9), 0 1px 2px rgba(0, 0, 0, 0.9);
}

.map-label:hover,
.map-label.is-selected {
  filter: brightness(1.28);
}

.map-label.is-selected .label-name {
  color: #ffffff;
}

.map-label.is-selected .label-value {
  color: #7ff7ff;
}

.map-label.is-compact .label-name {
  font-size: 12px;
}

.map-label.is-compact .label-value {
  font-size: 11px;
}

.map-error {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  color: #cfe9ff;
  font-size: 13px;
}
</style>

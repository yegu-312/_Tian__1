<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{ name: string; size?: number; strokeWidth?: number }>(),
  { size: 16, strokeWidth: 1.7 },
)

/** 统一线性图标，路径取自 24×24 视图，避免引入图标库 */
const paths: Record<string, string> = {
  user: 'M8 8a4 4 0 1 0 8 0 4 4 0 1 0-8 0M4 21a8 7 0 0 1 16 0',
  layers: 'M2 7l10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5',
  expand: 'M3 9V3h6M15 3h6v6M3 15v6h6M15 21h6v-6',
  eye: 'M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  gauge: 'M4.5 18a8.5 8.5 0 1 1 15 0M12 13.5 16 9M12 13.5a1.6 1.6 0 1 0 0 .1',
  clock: 'M12 7.5V12l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  waves: 'M3 8c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 13c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 18c2-2 4-2 6 0s4 2 6 0 4-2 6 0',
  fan: 'M12 12a2 2 0 1 0 0-.1M12 10c0-4-2-6-4.5-6C5.6 4 4.8 6.4 6.2 8.1 7.4 9.6 9.9 10 12 10M14 12c4 0 6-2 6-4.5 0-1.9-2.4-2.7-4.1-1.3C14.4 7.4 14 9.9 14 12M12 14c0 4 2 6 4.5 6 1.9 0 2.7-2.4 1.3-4.1C16.6 14.4 14.1 14 12 14M10 12c-4 0-6 2-6 4.5 0 1.9 2.4 2.7 4.1 1.3C9.6 16.6 10 14.1 10 12',
  document: 'M7 3h7l4 4v14H7V3ZM14 3v4h4M10 12h5M10 16h5',
  plus: 'M12 5v14M5 12h14',
  grid: 'M4 4h7v7H4V4ZM13 4h7v7h-7V4ZM4 13h7v7H4v-7ZM13 13h7v7h-7v-7Z',
  bolt: 'M13 3 5 13.5h5.5L10 21l8-11h-5.5L13 3Z',
  rewind: 'M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 8v4l3 2',
  chart: 'M4 19h16M7 16V9M12 16V5M17 16v-5',
  droplet: 'M12 3s6 6.2 6 10a6 6 0 0 1-12 0c0-3.8 6-10 6-10Z',
  thermometer: 'M10 14.8V5a2 2 0 1 1 4 0v9.8a4.5 4.5 0 1 1-4 0ZM12 9v7',
  flask: 'M9 3h6M10 3v6l-4.5 8.2A2 2 0 0 0 7.3 20h9.4a2 2 0 0 0 1.8-2.8L14 9V3M8 15h8',
  bell: 'M6 10a6 6 0 0 1 12 0c0 3 .8 4.8 2 6H4c1.2-1.2 2-3 2-6ZM9.5 19a2.6 2.6 0 0 0 5 0',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  sliders: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 7a2 2 0 1 0 0-.1M8 17a2 2 0 1 0 0-.1',
  users: 'M16 19v-1.5a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4V19M9.5 9.5a3.5 3.5 0 1 0 0-.1M17 4.5a3.5 3.5 0 0 1 0 7M21 19v-1.5a4 4 0 0 0-3-3.8',
  megaphone: 'M4 10v4h3l7 4V6L7 10H4ZM17 9a4 4 0 0 1 0 6',
  monitor: 'M3 5h18v11H3V5ZM8 20h8M12 16v4',
  camera: 'M4 7h3l1.5-2h7L17 7h3v12H4V7ZM12 9.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z',
  logout: 'M9 5H5v14h4M15 8l4 4-4 4M9 12h10',
  check: 'M4 12.5 9 17.5 20 6.5',
  close: 'M6 6l12 12M18 6 6 18',
  search: 'M11 18a7 7 0 1 0 0-.1M20 20l-4-4',
  chevron: 'M8 10l4 4 4-4',
  refresh: 'M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5',
  play: 'M8 5l11 7-11 7V5Z',
  pause: 'M9 5v14M15 5v14',
  download: 'M12 4v10M8 11l4 4 4-4M5 20h14',
  sun: 'M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9ZM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M18.8 5.2l-1.4 1.4M6.6 17.4l-1.4 1.4',
  cloud: 'M7 18h10a4.2 4.2 0 0 0 .3-8.4A5.7 5.7 0 0 0 6.6 10.9 3.6 3.6 0 0 0 7 18Z',
  rain: 'M7 15h10a4.2 4.2 0 0 0 .3-8.4A5.7 5.7 0 0 0 6.6 7.9 3.6 3.6 0 0 0 7 15ZM9.5 18l-1 2.5M13.5 18l-1 2.5M17.5 18l-1 2.5',
  storm: 'M7 15h10a4.2 4.2 0 0 0 .3-8.4A5.7 5.7 0 0 0 6.6 7.9 3.6 3.6 0 0 0 7 15ZM12.5 15.5 10.5 19h3l-2 3.5',
  snow: 'M7 15h10a4.2 4.2 0 0 0 .3-8.4A5.7 5.7 0 0 0 6.6 7.9 3.6 3.6 0 0 0 7 15ZM9 18.5h.01M12 19.5h.01M15 18.5h.01M9.5 21h.01M14.5 21h.01',
  chat: 'M21 12a8 8 0 0 1-8 8H5.6l-2.1 2.1c-.6.6-1.6.2-1.6-.7V12a8 8 0 0 1 8-8h3a8 8 0 0 1 8 8ZM8 11h.01M12 11h.01M16 11h.01',
}

const d = computed(() => paths[props.name] ?? paths.gauge)
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    :stroke-width="strokeWidth"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :d="d" />
  </svg>
</template>

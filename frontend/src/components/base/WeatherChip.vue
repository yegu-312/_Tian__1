<script setup lang="ts">
/* ==== AquaGuard · 顶栏天气卡片 ====
 * 收起时只显示图标 + 温度；点开显示体感、湿度、风力与未来 3 天。
 * 数据来自后端 /api/weather（在线取不到时后端用本地模型兜底）。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { weatherApi } from '@/api/weather'
import type { Weather } from '@/api/types'
import AppIcon from '@/components/base/AppIcon.vue'

const props = withDefaults(defineProps<{ pondId?: number | null }>(), { pondId: null })

const weather = ref<Weather | null>(null)
const open = ref(false)
const failed = ref(false)

const tempText = computed(() =>
  weather.value ? `${Math.round(weather.value.temperature)}°` : '--',
)

/** 有降雨/雷雨时给一句生产提示，把天气和养鱼动作挂上钩 */
const rainTip = computed(() => {
  const text = weather.value?.text ?? ''
  if (/雨/.test(text)) return '有降雨，建议提前开机增氧，留意塘口水位。'
  if (weather.value && weather.value.temperature >= 33) return '高温天气，注意夜间缺氧风险。'
  return ''
})

async function load() {
  try {
    weather.value = await weatherApi.current(props.pondId)
    failed.value = false
  } catch {
    failed.value = true
  }
}

function toggle() {
  open.value = !open.value
}

function onDocClick(event: MouseEvent) {
  const target = event.target as HTMLElement
  if (!target.closest('.weather-wrap')) open.value = false
}

let timer: number | undefined

onMounted(async () => {
  await load()
  timer = window.setInterval(load, 30 * 60 * 1000)
  document.addEventListener('click', onDocClick)
})

// 切换塘口后天气跟着换城市
watch(
  () => props.pondId,
  () => load(),
)

onBeforeUnmount(() => {
  if (timer) window.clearInterval(timer)
  document.removeEventListener('click', onDocClick)
})
</script>

<template>
  <div v-if="weather && !failed" class="weather-wrap">
    <button class="weather-chip" type="button" :aria-expanded="open" @click.stop="toggle">
      <AppIcon :name="weather.icon" :size="15" />
      <span class="weather-temp">{{ tempText }}</span>
      <span class="weather-text hide-sm">{{ weather.text }}</span>
      <AppIcon class="weather-caret" name="chevron" :size="12" />
    </button>

    <div v-if="open" class="weather-pop">
      <div class="pop-head">
        <div class="grow">
          <div class="pop-city">{{ weather.city }} · {{ weather.text }}</div>
          <div class="pop-temp">
            {{ Math.round(weather.temperature) }}<span>℃</span>
          </div>
          <div class="pop-sub">体感 {{ Math.round(weather.feelsLike) }}℃　湿度 {{ weather.humidity }}%　{{ weather.windDir }} {{ weather.windSpeed }} m/s</div>
        </div>
        <AppIcon :name="weather.icon" :size="38" />
      </div>

      <div class="pop-days">
        <div v-for="day in weather.daily" :key="day.date" class="pop-day">
          <span class="day-week">{{ day.week }}</span>
          <span class="day-date">{{ day.date }}</span>
          <AppIcon :name="day.icon" :size="15" />
          <span class="day-text">{{ day.text }}</span>
          <span class="day-range">{{ Math.round(day.min) }}° / {{ Math.round(day.max) }}°</span>
        </div>
      </div>

      <div v-if="rainTip" class="pop-tip">{{ rainTip }}</div>

      <div class="pop-foot">
        <span>{{ weather.source === 'local' ? '离线模拟天气' : '在线天气' }} · {{ weather.updatedAt }}</span>
        <button class="btn btn-ghost btn-sm" type="button" @click="load">
          <AppIcon name="refresh" :size="12" />
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.weather-wrap {
  position: relative;
}

.weather-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 32px;
  padding: 0 10px;
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
  background: none;
  color: var(--ink-2);
  font-family: inherit;
  font-size: 13px;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s;
}

.weather-chip:hover {
  background: var(--surface);
  border-color: var(--border-strong);
}

.weather-temp {
  font-family: 'JetBrains Mono', monospace;
  font-size: 13px;
  color: var(--ink);
}

.weather-caret {
  color: var(--muted);
}

.weather-pop {
  position: absolute;
  right: 0;
  top: 40px;
  width: 300px;
  padding: 14px 16px 10px;
  border-radius: var(--radius);
  background: var(--surface);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-md);
  z-index: 60;
}

.pop-head {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  color: var(--primary-strong);
}

.pop-city {
  font-size: 13px;
  color: var(--ink-2);
}

.pop-temp {
  font-family: 'JetBrains Mono', monospace;
  font-size: 30px;
  line-height: 1.1;
  color: var(--ink);
  margin: 2px 0 4px;
}

.pop-temp span {
  font-size: 14px;
  color: var(--muted);
  margin-left: 2px;
}

.pop-sub {
  font-size: 11.5px;
  color: var(--muted);
}

.pop-days {
  margin-top: 12px;
  border-top: 1px solid var(--border);
  padding-top: 8px;
}

.pop-day {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 0;
  font-size: 12px;
  color: var(--ink-2);
}

.day-week {
  width: 32px;
  color: var(--ink);
}

.day-date {
  width: 40px;
  color: var(--muted);
  font-family: 'JetBrains Mono', monospace;
  font-size: 11px;
}

.day-text {
  flex: 1;
}

.day-range {
  font-family: 'JetBrains Mono', monospace;
  font-size: 11.5px;
  color: var(--muted);
}

.pop-tip {
  margin-top: 8px;
  padding: 7px 9px;
  border-radius: var(--radius-sm);
  background: var(--warning-soft);
  color: var(--warning);
  font-size: 11.5px;
  line-height: 1.5;
}

.pop-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 8px;
  padding-top: 6px;
  border-top: 1px solid var(--border);
  font-size: 11px;
  color: var(--muted);
}

@media (max-width: 860px) {
  .hide-sm {
    display: none;
  }
  .weather-pop {
    width: 264px;
  }
}
</style>

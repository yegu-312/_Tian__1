<script setup lang="ts">
/* ==== AquaGuard · 科技主题顶栏 ====
 * 纯展示组件：时间由自身驱动，其余信息全部由父级传入，不做任何模拟数据。
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import dayjs from 'dayjs'
import 'dayjs/locale/zh-cn'

interface LocationInfo {
  city: string
  district: string
  farm: string
}

interface WeatherInfo {
  temp: number
  text: string
  icon: string
}

interface Props {
  title?: string
  subtitle?: string
  location?: LocationInfo | null
  weather?: WeatherInfo | null
  pendingAlerts?: number
  userName?: string
  userRole?: string
  showActions?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  title: '',
  subtitle: '',
  location: null,
  weather: null,
  pendingAlerts: 0,
  userName: '',
  userRole: '',
  showActions: true,
})

const emit = defineEmits<{
  refresh: []
  alerts: []
  settings: []
  user: []
}>()

dayjs.locale('zh-cn')

const now = ref(dayjs())
let timer: number | undefined

const clock = computed(() => now.value.format('HH:mm:ss'))
const calendar = computed(() => now.value.format('YYYY年M月D日 dddd'))

const userInitial = computed(() => props.userName.slice(0, 1) || '—')
const alertBadge = computed(() => (props.pendingAlerts > 99 ? '99+' : String(props.pendingAlerts)))

onMounted(() => {
  timer = window.setInterval(() => (now.value = dayjs()), 1000)
})

onBeforeUnmount(() => {
  if (timer) window.clearInterval(timer)
})
</script>

<template>
  <header class="tech-header">
    <div class="header-glow" />

    <div class="header-left">
      <div class="header-title">
        <h1 class="title-text">{{ title }}</h1>
        <p v-if="subtitle" class="title-sub">{{ subtitle }}</p>
      </div>
      <slot name="leading" />
    </div>

    <div class="header-right">
      <div v-if="location" class="info-chip">
        <span class="chip-icon">📍</span>
        <div class="chip-text">
          <span class="chip-main">{{ location.city }}{{ location.district }}</span>
          <span class="chip-sub">{{ location.farm }}</span>
        </div>
      </div>

      <div v-if="weather" class="info-chip">
        <span class="chip-icon">{{ weather.icon }}</span>
        <div class="chip-text">
          <span class="chip-main">{{ Math.round(weather.temp) }}° {{ weather.text }}</span>
          <span class="chip-sub">实时天气</span>
        </div>
      </div>

      <div class="info-chip clock">
        <span class="live-dot" />
        <div class="chip-text">
          <span class="chip-main mono">{{ clock }}</span>
          <span class="chip-sub">{{ calendar }}</span>
        </div>
      </div>

      <div v-if="showActions" class="actions">
        <button class="icon-btn" title="刷新数据" @click="emit('refresh')">⟳</button>
        <button class="icon-btn" title="告警中心" @click="emit('alerts')">
          🔔
          <span v-if="pendingAlerts > 0" class="badge">{{ alertBadge }}</span>
        </button>
        <button class="icon-btn" title="系统设置" @click="emit('settings')">⚙</button>
      </div>

      <button class="user-chip" type="button" @click="emit('user')">
        <span class="avatar">{{ userInitial }}</span>
        <span class="user-text">
          <span class="user-name">{{ userName }}</span>
          <span class="user-role">{{ userRole }}</span>
        </span>
      </button>
    </div>
  </header>
</template>

<style scoped>
.tech-header {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--tech-space-lg);
  height: 72px;
  padding: 0 var(--tech-space-xl);
  background: var(--tech-bg-surface);
  border-bottom: var(--tech-border-primary);
  z-index: 10;
}

.header-glow {
  position: absolute;
  inset: auto 0 0;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(100, 255, 218, 0.25), transparent);
  pointer-events: none;
}

.header-left {
  display: flex;
  align-items: center;
  gap: var(--tech-space-lg);
  min-width: 0;
}

.title-text {
  margin: 0;
  font-size: 19px;
  font-weight: 600;
  letter-spacing: 0.3px;
  color: var(--tech-text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.title-sub {
  margin: 3px 0 0;
  font-size: 12px;
  color: var(--tech-text-tertiary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.header-right {
  display: flex;
  align-items: center;
  gap: var(--tech-space-sm);
  flex-shrink: 0;
}

.info-chip {
  display: flex;
  align-items: center;
  gap: var(--tech-space-sm);
  padding: 6px 12px;
  border-radius: var(--tech-radius-md);
  background: rgba(255, 255, 255, 0.03);
  border: var(--tech-border-primary);
}

.chip-icon {
  font-size: 15px;
  line-height: 1;
}

.chip-text {
  display: flex;
  flex-direction: column;
  line-height: 1.25;
}

.chip-main {
  font-size: 13px;
  color: var(--tech-text-primary);
  white-space: nowrap;
}

.chip-sub {
  font-size: 10.5px;
  color: var(--tech-text-tertiary);
  white-space: nowrap;
}

.mono {
  font-family: var(--tech-font-mono);
  letter-spacing: 0.5px;
}

.live-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--tech-success);
  box-shadow: 0 0 8px var(--tech-success);
  animation: live-pulse 2s ease-in-out infinite;
}

.actions {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 4px;
}

.icon-btn {
  position: relative;
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: var(--tech-radius-md);
  border: var(--tech-border-primary);
  background: rgba(255, 255, 255, 0.03);
  color: var(--tech-text-secondary);
  font-size: 14px;
  cursor: pointer;
  transition: all var(--tech-transition-fast);
}

.icon-btn:hover {
  color: var(--tech-text-primary);
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(100, 255, 218, 0.28);
}

.badge {
  position: absolute;
  top: -5px;
  right: -5px;
  min-width: 17px;
  height: 17px;
  padding: 0 4px;
  border-radius: 9px;
  background: var(--tech-error);
  border: 2px solid var(--tech-bg-surface);
  color: #fff;
  font-size: 10px;
  font-weight: 600;
  line-height: 13px;
}

.user-chip {
  display: flex;
  align-items: center;
  gap: var(--tech-space-sm);
  padding: 5px 12px 5px 6px;
  border-radius: var(--tech-radius-md);
  border: var(--tech-border-primary);
  background: rgba(255, 255, 255, 0.03);
  color: inherit;
  font-family: inherit;
  cursor: pointer;
  transition: all var(--tech-transition-fast);
}

.user-chip:hover {
  background: rgba(255, 255, 255, 0.07);
  border-color: rgba(100, 255, 218, 0.28);
}

.avatar {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--tech-primary), var(--tech-accent));
  color: #fff;
  font-size: 12px;
  font-weight: 600;
}

.user-text {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  line-height: 1.25;
}

.user-name {
  font-size: 12.5px;
  color: var(--tech-text-primary);
  white-space: nowrap;
}

.user-role {
  font-size: 10.5px;
  color: var(--tech-text-tertiary);
  white-space: nowrap;
}

@keyframes live-pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.45;
  }
}

@media (max-width: 1400px) {
  .info-chip:nth-child(1) {
    display: none;
  }
}

@media (max-width: 1100px) {
  .info-chip {
    display: none;
  }
  .user-text {
    display: none;
  }
}

@media (max-width: 720px) {
  .tech-header {
    height: auto;
    flex-direction: column;
    align-items: stretch;
    gap: var(--tech-space-md);
    padding: var(--tech-space-md);
  }
  .header-right {
    justify-content: space-between;
  }
  .actions {
    order: -1;
  }
}
</style>

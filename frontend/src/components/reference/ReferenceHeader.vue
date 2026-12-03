<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { dateTime } from '@/utils/format'
import AppIcon from '@/components/base/AppIcon.vue'

interface Props {
  location?: string
  weather?: {
    temp: number
    text: string
    icon: string
  } | null
  pendingAlerts?: number
  userName?: string
  userRole?: string
}

const props = withDefaults(defineProps<Props>(), {
  location: '',
  pendingAlerts: 0,
  userName: '',
  userRole: '',
})

const emit = defineEmits<{
  refresh: []
  alerts: []
  user: []
}>()

// 实时时钟
const clock = ref('--:--:--')
const date = ref('--月--日 --')
let clockTimer: number | undefined

function updateClock() {
  const now = new Date()
  clock.value = now.toLocaleTimeString('zh-CN', { hour12: false })
  date.value = now.toLocaleDateString('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
  })
}

onMounted(() => {
  updateClock()
  clockTimer = window.setInterval(updateClock, 1000)
})

onBeforeUnmount(() => {
  if (clockTimer) window.clearInterval(clockTimer)
})

function badgeText(badge: number) {
  return badge > 99 ? '99+' : String(badge)
}

// 用户姓名的首字母
const userInitial = computed(() => {
  if (!props.userName) return 'A'
  return props.userName.charAt(0).toUpperCase()
})
</script>

<template>
  <header class="reference-header">
    <!-- 左侧：位置与状态 -->
    <div class="header-left">
      <div class="location-chip">
        <img src="/assets/icons/pin.svg" alt="位置" class="chip-icon" width="16" height="16" />
        <span class="chip-text">{{ location }}</span>
        <AppIcon name="chevron-down" class="chip-chevron" :size="14" />
      </div>

      <div class="status-chip">
        <span class="dot live" />
        <span class="chip-text">实时</span>
      </div>
    </div>

    <!-- 中间：天气与时钟 -->
    <div class="header-center">
      <div v-if="weather" class="weather-chip">
        <img :src="`/assets/icons/${weather.icon}.svg`" alt="天气" class="chip-icon" width="20" height="20" />
        <div class="chip-text-group">
          <span class="chip-main">{{ Math.round(weather.temp) }}°C</span>
          <span class="chip-sub">{{ weather.text }}</span>
        </div>
      </div>

      <div class="clock-chip">
        <img src="/assets/icons/clock.svg" alt="时间" class="chip-icon" width="20" height="20" />
        <div class="chip-text-group">
          <span class="chip-main mono">{{ clock }}</span>
          <span class="chip-sub">{{ date }}</span>
        </div>
      </div>
    </div>

    <!-- 右侧：控制与用户 -->
    <div class="header-right">
      <button type="button" class="control-btn" title="刷新" @click="emit('refresh')">
        <img src="/assets/icons/refresh.svg" alt="刷新" width="20" height="20" />
      </button>

      <button type="button" class="alert-btn" title="告警" @click="emit('alerts')">
        <img src="/assets/icons/bell.svg" alt="告警" width="20" height="20" />
        <div v-if="pendingAlerts > 0" class="alert-badge">
          {{ badgeText(pendingAlerts) }}
        </div>
      </button>

      <div class="user-profile" @click="emit('user')">
        <div class="user-avatar">
          {{ userInitial }}
        </div>
        <div class="user-info">
          <div class="user-name">{{ userName }}</div>
          <div class="user-role">{{ userRole }}</div>
        </div>
        <AppIcon name="chevron-down" class="user-chevron" :size="14" />
      </div>
    </div>
  </header>
</template>

<style scoped>
.reference-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 16px 0 20px;
  margin-bottom: 8px;
  background: var(--glass);
  backdrop-filter: blur(14px) saturate(125%);
  border-bottom: 1px solid var(--border);
}

.header-left,
.header-center,
.header-right {
  display: flex;
  align-items: center;
  gap: 12px;
}

/* 位置芯片 */
.location-chip {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  padding: 0 14px;
  border-radius: var(--radius-md);
  background: var(--glass);
  border: 1px solid var(--glass-border);
  color: var(--ink);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: background var(--transition-fast), border-color var(--transition-fast);
}

.location-chip:hover {
  background: var(--glass-strong);
  border-color: var(--primary);
}

.chip-icon {
  color: var(--ink-2);
  flex-shrink: 0;
}

.chip-text {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 180px;
}

.chip-chevron {
  color: var(--muted);
  margin-left: 2px;
}

/* 状态芯片 */
.status-chip {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  padding: 0 12px;
  border-radius: var(--radius-md);
  background: rgba(23, 167, 122, 0.12);
  color: var(--success);
  font-size: 14px;
  font-weight: 500;
}

.dot.live {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--success);
  box-shadow: 0 0 0 3px rgba(23, 167, 122, 0.25);
  animation: pulse 1.6s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.35; }
}

/* 天气芯片 */
.weather-chip {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 48px;
  padding: 0 16px;
  border-radius: var(--radius);
  background: var(--glass);
  border: 1px solid var(--glass-border);
  color: var(--ink);
  transition: background var(--transition-fast);
}

.weather-chip:hover {
  background: var(--glass-strong);
}

.chip-text-group {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.chip-main {
  font-size: 16px;
  font-weight: 600;
  line-height: 1.2;
}

.chip-sub {
  font-size: 12px;
  color: var(--muted);
  line-height: 1.2;
}

.mono {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
}

/* 时钟芯片 */
.clock-chip {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 48px;
  padding: 0 16px;
  border-radius: var(--radius);
  background: var(--glass);
  border: 1px solid var(--glass-border);
  color: var(--ink);
  transition: background var(--transition-fast);
}

.clock-chip:hover {
  background: var(--glass-strong);
}

/* 控制按钮 */
.control-btn {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: var(--radius);
  background: var(--glass);
  border: 1px solid var(--glass-border);
  color: var(--ink);
  cursor: pointer;
  transition: background var(--transition-fast), transform var(--transition-fast);
}

.control-btn:hover {
  background: var(--glass-strong);
  transform: rotate(45deg);
}

.control-btn img {
  color: currentColor;
  transition: color var(--transition-fast);
}

.control-btn:hover img {
  color: var(--primary);
}

/* 告警按钮 */
.alert-btn {
  position: relative;
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: var(--radius);
  background: var(--glass);
  border: 1px solid var(--glass-border);
  color: var(--ink);
  cursor: pointer;
  transition: background var(--transition-fast);
}

.alert-btn:hover {
  background: var(--glass-strong);
  border-color: rgba(230, 94, 99, 0.3);
}

.alert-badge {
  position: absolute;
  top: 4px;
  right: 4px;
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  border-radius: 10px;
  background: var(--danger);
  color: white;
  font-size: 12px;
  font-weight: 700;
  line-height: 20px;
  text-align: center;
}

/* 用户资料 */
.user-profile {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 48px;
  padding: 0 16px;
  border-radius: var(--radius);
  background: var(--glass);
  border: 1px solid var(--glass-border);
  color: var(--ink);
  cursor: pointer;
  transition: background var(--transition-fast);
}

.user-profile:hover {
  background: var(--glass-strong);
  border-color: var(--primary);
}

.user-avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--primary), var(--cyan));
  color: white;
  display: grid;
  place-items: center;
  font-size: 16px;
  font-weight: 600;
  flex-shrink: 0;
}

.user-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.user-name {
  font-size: 14px;
  font-weight: 600;
  line-height: 1.2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.user-role {
  font-size: 12px;
  color: var(--muted);
  line-height: 1.2;
}

.user-chevron {
  color: var(--muted);
  margin-left: 4px;
}

/* 响应式 */
@media (max-width: 1200px) {
  .chip-text {
    max-width: 140px;
  }

  .weather-chip,
  .clock-chip {
    padding: 0 12px;
  }

  .user-info {
    display: none;
  }
}

@media (max-width: 960px) {
  .reference-header {
    flex-wrap: wrap;
    gap: 16px;
    padding: 12px 0 16px;
  }

  .header-left,
  .header-center,
  .header-right {
    flex: 1 1 100%;
    justify-content: space-between;
  }

  .chip-text {
    max-width: 120px;
  }

  .weather-chip,
  .clock-chip {
    padding: 0 12px;
    flex: 1;
  }

  .control-btn,
  .alert-btn,
  .user-profile {
    flex: 0 0 auto;
  }
}
</style>

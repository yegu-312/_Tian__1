<script setup lang="ts">
/* ==== AquaGuard · 顶栏 ====
 * 纯展示组件：时间由自身驱动，其余信息全部由父级传入，不做任何模拟数据。
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import dayjs from 'dayjs'
import 'dayjs/locale/zh-cn'
import AppIcon from '@/components/base/AppIcon.vue'

interface WeatherInfo {
  temp: number
  text: string
  icon: string
}

interface Props {
  title?: string
  subtitle?: string
  weather?: WeatherInfo | null
  pendingAlerts?: number
  userName?: string
  userRole?: string
}

const props = withDefaults(defineProps<Props>(), {
  title: '',
  subtitle: '',
  weather: null,
  pendingAlerts: 0,
  userName: '',
  userRole: '',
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
const calendar = computed(() => now.value.format('M月D日 ddd'))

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
  <header class="header">
    <div class="heading">
      <h1>{{ title }}</h1>
      <p v-if="subtitle">{{ subtitle }}</p>
    </div>

    <slot name="leading" />

    <div class="tools">
      <div v-if="weather" class="chip">
        <AppIcon class="chip-icon" :name="weather.icon" :size="18" />
        <div class="chip-body">
          <span class="chip-main">{{ Math.round(weather.temp) }}°C</span>
          <span class="chip-sub">{{ weather.text }}</span>
        </div>
      </div>

      <div class="chip">
        <span class="live-dot" />
        <div class="chip-body">
          <span class="chip-main mono">{{ clock }}</span>
          <span class="chip-sub">{{ calendar }}</span>
        </div>
      </div>

      <div class="actions">
        <button type="button" class="icon-btn" title="刷新数据" @click="emit('refresh')">
          <AppIcon name="refresh" :size="18" />
        </button>
        <button type="button" class="icon-btn" title="告警中心" @click="emit('alerts')">
          <AppIcon name="bell" :size="18" />
          <span v-if="pendingAlerts > 0" class="badge">{{ alertBadge }}</span>
        </button>
        <button type="button" class="icon-btn" title="系统设置" @click="emit('settings')">
          <AppIcon name="sliders" :size="18" />
        </button>
      </div>

      <button type="button" class="user" @click="emit('user')">
        <span class="avatar">{{ userInitial }}</span>
        <span class="user-body">
          <span class="user-name">{{ userName }}</span>
          <span class="user-role">{{ userRole }}</span>
        </span>
      </button>
    </div>
  </header>
</template>

<style scoped>
.header {
  position: sticky;
  top: 0;
  display: flex;
  align-items: center;
  gap: 16px;
  min-height: 68px;
  padding: 0 24px;
  background: var(--topbar);
  backdrop-filter: blur(16px);
  border-bottom: 1px solid var(--border);
  z-index: 15;
}

.heading {
  min-width: 0;
  flex-shrink: 1;
}

.heading h1 {
  margin: 0;
  font-size: 21px;
  font-weight: 700;
  line-height: 1.25;
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.heading p {
  margin: 2px 0 0;
  font-size: 13px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tools {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-left: auto;
  flex-shrink: 0;
}

.chip {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 42px;
  padding: 0 13px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: rgba(255, 255, 255, 0.7);
}

.chip-icon {
  color: var(--primary);
}

.chip-body {
  display: flex;
  flex-direction: column;
  line-height: 1.25;
}

.chip-main {
  font-size: 14px;
  font-weight: 600;
  color: var(--ink);
}

.chip-sub {
  font-size: 11px;
  color: var(--muted);
}

.mono {
  font-family: var(--font-mono);
  letter-spacing: 0.3px;
}

.live-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--success);
  box-shadow: 0 0 0 3px rgba(23, 166, 115, 0.16);
  animation: tech-pulse 2.2s ease-in-out infinite;
}

.actions {
  display: flex;
  gap: 6px;
}

.icon-btn {
  position: relative;
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: rgba(255, 255, 255, 0.7);
  color: var(--ink-2);
  cursor: pointer;
  transition: all var(--tech-transition-fast);
}

.icon-btn:hover {
  color: var(--primary-strong);
  border-color: rgba(11, 145, 205, 0.35);
  background: #fff;
}

.badge {
  position: absolute;
  top: -6px;
  right: -6px;
  min-width: 19px;
  height: 19px;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--danger);
  border: 2px solid #fff;
  color: #fff;
  font-size: 10px;
  font-weight: 700;
  line-height: 15px;
  text-align: center;
}

.user {
  display: flex;
  align-items: center;
  gap: 9px;
  height: 42px;
  padding: 0 13px 0 6px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: rgba(255, 255, 255, 0.7);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--tech-transition-fast);
}

.user:hover {
  border-color: rgba(11, 145, 205, 0.35);
  background: #fff;
}

.avatar {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: linear-gradient(140deg, var(--primary), var(--accent));
  color: #fff;
  font-size: 13px;
  font-weight: 700;
}

.user-body {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  line-height: 1.25;
}

.user-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--ink);
  white-space: nowrap;
}

.user-role {
  font-size: 11px;
  color: var(--muted);
  white-space: nowrap;
}

@media (max-width: 1320px) {
  .chip {
    display: none;
  }
}

@media (max-width: 960px) {
  .header {
    flex-wrap: wrap;
    padding: 12px 16px;
    gap: 10px;
  }

  .heading h1 {
    font-size: 18px;
  }

  .tools {
    width: 100%;
    justify-content: space-between;
  }

  .chip {
    display: flex;
  }

  .user-body {
    display: none;
  }
}

@media (max-width: 560px) {
  .chip {
    display: none;
  }
}
</style>

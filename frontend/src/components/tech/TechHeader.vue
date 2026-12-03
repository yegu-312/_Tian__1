<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import { format } from 'date-fns'
import { zhCN } from 'date-fns/locale'

interface Props {
  title?: string
  subtitle?: string
  showTime?: boolean
  showWeather?: boolean
  showLocation?: boolean
  showActions?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  title: '',
  subtitle: '',
  showTime: true,
  showWeather: true,
  showLocation: true,
  showActions: true
})

const emit = defineEmits<{
  'time-click': []
  'weather-click': []
  'location-click': []
  'action-click': [action: string]
}>()

// 实时时间
const currentTime = ref<Date>(new Date())
const timeInterval = ref<NodeJS.Timeout>()

const formattedTime = computed(() => {
  return format(currentTime.value, 'HH:mm:ss', { locale: zhCN })
})

const formattedDate = computed(() => {
  return format(currentTime.value, 'yyyy年MM月dd日 EEEE', { locale: zhCN })
})

// 模拟天气数据
const weatherData = ref({
  temp: 27,
  condition: '中雨',
  humidity: 85,
  icon: '🌧️'
})

// 模拟位置数据
const locationData = ref({
  city: '南昌市',
  district: '东湖区',
  farm: '智能养殖场'
})

// 通知数量
const notificationCount = ref(92)

// 用户信息
const userInfo = ref({
  name: '张建国',
  role: '养殖户',
  avatar: '张'
})

const startTimeUpdate = () => {
  timeInterval.value = setInterval(() => {
    currentTime.value = new Date()
  }, 1000)
}

const stopTimeUpdate = () => {
  if (timeInterval.value) {
    clearInterval(timeInterval.value)
  }
}

onMounted(() => {
  startTimeUpdate()
})

onBeforeUnmount(() => {
  stopTimeUpdate()
})

const handleTimeClick = () => {
  emit('time-click')
}

const handleWeatherClick = () => {
  emit('weather-click')
}

const handleLocationClick = () => {
  emit('location-click')
}

const handleActionClick = (action: string) => {
  emit('action-click', action)
}

const handleUserClick = () => {
  emit('action-click', 'user')
}
</script>

<template>
  <header class="tech-header">
    <!-- 背景发光效果 -->
    <div class="header-background"></div>
    <div class="header-glow"></div>

    <!-- 左侧：标题和面包屑 -->
    <div class="header-left">
      <div class="header-title" v-if="title">
        <h1 class="title-text">{{ title }}</h1>
        <div class="title-sub" v-if="subtitle">{{ subtitle }}</div>
      </div>

      <!-- 面包屑导航 -->
      <div class="breadcrumb" v-if="$slots.breadcrumb">
        <slot name="breadcrumb"></slot>
      </div>
    </div>

    <!-- 右侧：信息区域 -->
    <div class="header-right">
      <!-- 位置信息 -->
      <div
        class="info-item location"
        v-if="showLocation"
        @click="handleLocationClick"
      >
        <div class="info-icon">📍</div>
        <div class="info-content">
          <div class="info-main">{{ locationData.city }}{{ locationData.district }}</div>
          <div class="info-sub">{{ locationData.farm }}</div>
        </div>
        <div class="info-arrow">⌄</div>
      </div>

      <!-- 天气信息 -->
      <div
        class="info-item weather"
        v-if="showWeather"
        @click="handleWeatherClick"
      >
        <div class="info-icon">{{ weatherData.icon }}</div>
        <div class="info-content">
          <div class="info-main">{{ weatherData.temp }}° {{ weatherData.condition }}</div>
          <div class="info-sub">湿度 {{ weatherData.humidity }}%</div>
        </div>
      </div>

      <!-- 时间信息 -->
      <div
        class="info-item time"
        v-if="showTime"
        @click="handleTimeClick"
      >
        <div class="info-icon">
          <div class="time-dot tech-pulse"></div>
        </div>
        <div class="info-content">
          <div class="info-main">{{ formattedTime }}</div>
          <div class="info-sub">{{ formattedDate }}</div>
        </div>
      </div>

      <!-- 操作按钮 -->
      <div class="action-buttons" v-if="showActions">
        <button class="action-btn refresh" @click="handleActionClick('refresh')">
          <span class="btn-icon">⟳</span>
        </button>

        <button class="action-btn notifications" @click="handleActionClick('notifications')">
          <span class="btn-icon">🔔</span>
          <span class="btn-badge" v-if="notificationCount > 0">{{ notificationCount > 99 ? '99+' : notificationCount }}</span>
        </button>

        <button class="action-btn settings" @click="handleActionClick('settings')">
          <span class="btn-icon">⚙️</span>
        </button>
      </div>

      <!-- 用户信息 -->
      <div class="user-info" @click="handleUserClick">
        <div class="user-avatar">
          {{ userInfo.avatar }}
        </div>
        <div class="user-details">
          <div class="user-name">{{ userInfo.name }}</div>
          <div class="user-role">{{ userInfo.role }}</div>
        </div>
        <div class="user-menu">⋮</div>
      </div>
    </div>
  </header>
</template>

<style scoped>
.tech-header {
  position: relative;
  height: 72px;
  background: var(--tech-bg-surface);
  border-bottom: var(--tech-border-primary);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 var(--tech-space-xl);
  transition: all var(--tech-transition-normal);
  z-index: 10;
}

.header-background {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: linear-gradient(90deg,
    rgba(14, 148, 136, 0.05) 0%,
    transparent 50%,
    rgba(14, 148, 136, 0.05) 100%);
  pointer-events: none;
}

.header-glow {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(90deg,
    transparent,
    rgba(100, 255, 218, 0.2),
    transparent);
  pointer-events: none;
}

.header-left {
  display: flex;
  align-items: center;
  gap: var(--tech-space-xl);
  min-width: 0;
}

.header-title {
  min-width: 0;
}

.title-text {
  font-size: 20px;
  font-weight: 600;
  color: var(--tech-text-primary);
  margin: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.2;
}

.title-sub {
  font-size: 12px;
  color: var(--tech-text-tertiary);
  margin-top: var(--tech-space-xs);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.breadcrumb {
  display: flex;
  align-items: center;
  gap: var(--tech-space-sm);
  font-size: 14px;
  color: var(--tech-text-secondary);
}

.header-right {
  display: flex;
  align-items: center;
  gap: var(--tech-space-lg);
  flex-shrink: 0;
}

.info-item {
  display: flex;
  align-items: center;
  gap: var(--tech-space-sm);
  padding: var(--tech-space-sm) var(--tech-space-md);
  background: rgba(255, 255, 255, 0.03);
  border: var(--tech-border-primary);
  border-radius: var(--tech-radius-md);
  cursor: pointer;
  transition: all var(--tech-transition-fast);
  min-width: 0;
}

.info-item:hover {
  background: rgba(255, 255, 255, 0.05);
  border-color: rgba(255, 255, 255, 0.2);
  transform: translateY(-1px);
}

.info-icon {
  font-size: 18px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}

.time-dot {
  width: 8px;
  height: 8px;
  background: var(--tech-success);
  border-radius: 50%;
  box-shadow: 0 0 8px var(--tech-success);
}

.info-content {
  min-width: 0;
}

.info-main {
  font-size: 14px;
  font-weight: 500;
  color: var(--tech-text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.2;
}

.info-sub {
  font-size: 11px;
  color: var(--tech-text-tertiary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.2;
  margin-top: 2px;
}

.info-arrow {
  color: var(--tech-text-tertiary);
  font-size: 16px;
  margin-left: var(--tech-space-xs);
}

.action-buttons {
  display: flex;
  align-items: center;
  gap: var(--tech-space-sm);
  margin: 0 var(--tech-space-md);
}

.action-btn {
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.03);
  border: var(--tech-border-primary);
  border-radius: var(--tech-radius-md);
  color: var(--tech-text-secondary);
  font-size: 16px;
  cursor: pointer;
  transition: all var(--tech-transition-fast);
  position: relative;
}

.action-btn:hover {
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(255, 255, 255, 0.2);
  color: var(--tech-text-primary);
  transform: translateY(-1px);
}

.btn-badge {
  position: absolute;
  top: -4px;
  right: -4px;
  min-width: 18px;
  height: 18px;
  padding: 0 4px;
  background: var(--tech-error);
  color: white;
  font-size: 10px;
  font-weight: 600;
  border-radius: 9px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px solid var(--tech-bg-surface);
}

.notifications:hover .btn-badge {
  animation: bounce 0.5s ease;
}

.user-info {
  display: flex;
  align-items: center;
  gap: var(--tech-space-md);
  padding: var(--tech-space-sm) var(--tech-space-md);
  background: rgba(255, 255, 255, 0.03);
  border: var(--tech-border-primary);
  border-radius: var(--tech-radius-md);
  cursor: pointer;
  transition: all var(--tech-transition-fast);
  min-width: 0;
}

.user-info:hover {
  background: rgba(255, 255, 255, 0.05);
  border-color: rgba(255, 255, 255, 0.2);
}

.user-avatar {
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--tech-primary);
  color: white;
  font-size: 14px;
  font-weight: 600;
  border-radius: var(--tech-radius-round);
  flex-shrink: 0;
}

.user-details {
  min-width: 0;
}

.user-name {
  font-size: 14px;
  font-weight: 500;
  color: var(--tech-text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.2;
}

.user-role {
  font-size: 11px;
  color: var(--tech-text-tertiary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.2;
  margin-top: 2px;
}

.user-menu {
  color: var(--tech-text-tertiary);
  font-size: 20px;
  margin-left: var(--tech-space-xs);
  transform: rotate(90deg);
}

@keyframes bounce {
  0%, 100% {
    transform: scale(1);
  }
  50% {
    transform: scale(1.2);
  }
}

/* 响应式设计 */
@media (max-width: 1200px) {
  .tech-header {
    padding: 0 var(--tech-space-lg);
  }

  .location .info-sub,
  .weather .info-sub,
  .time .info-sub {
    display: none;
  }
}

@media (max-width: 992px) {
  .tech-header {
    height: auto;
    padding: var(--tech-space-md) var(--tech-space-lg);
    flex-direction: column;
    gap: var(--tech-space-md);
  }

  .header-left {
    width: 100%;
    justify-content: space-between;
  }

  .header-right {
    width: 100%;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: var(--tech-space-md);
  }

  .info-item {
    flex: 1;
    min-width: 120px;
  }

  .action-buttons {
    order: 3;
    width: 100%;
    justify-content: center;
    margin: var(--tech-space-md) 0 0;
  }

  .user-info {
    order: 4;
    flex: 1;
    justify-content: center;
  }
}

@media (max-width: 576px) {
  .tech-header {
    padding: var(--tech-space-md);
  }

  .title-text {
    font-size: 18px;
  }

  .info-item {
    min-width: 100px;
  }

  .user-name {
    display: none;
  }

  .user-details {
    display: none;
  }

  .user-menu {
    display: none;
  }
}
</style>
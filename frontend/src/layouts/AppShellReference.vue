<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import { usePondStore } from '@/stores/pond'
import { useRealtimeStore } from '@/stores/realtime'
import { useUiStore } from '@/stores/ui'
import { adminMenu, farmMenu, flattenMenu, type MenuItem } from '@/router/menu'
import { weatherApi } from '@/api/weather'
import { clockTime } from '@/utils/format'
import type { Weather } from '@/api/types'

import AppIcon from '@/components/base/AppIcon.vue'
import ReferenceSidebar from '@/components/reference/ReferenceSidebar.vue'
import ReferenceHeader from '@/components/reference/ReferenceHeader.vue'
import MetricCard from '@/components/reference/MetricCard.vue'
import OxygenTrendChart from '@/components/reference/OxygenTrendChart.vue'
import AeratorControl from '@/components/reference/AeratorControl.vue'
import PondVideo from '@/components/reference/PondVideo.vue'
import RecentAlerts from '@/components/reference/RecentAlerts.vue'
import DailySummary from '@/components/reference/DailySummary.vue'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const pondStore = usePondStore()
const realtime = useRealtimeStore()
const ui = useUiStore()

const { ponds, activeId, activePond, hasActivePonds } = storeToRefs(pondStore)
const { data: live, online } = storeToRefs(realtime)
const { pendingAlerts } = storeToRefs(ui)

const collapsed = ref(false)
const weather = ref<Weather | null>(null)

const isAdminArea = computed(() => route.path.startsWith('/admin'))
const isFarmArea = computed(() => !isAdminArea.value && route.path !== '/screen')

const pageTitle = computed(() => (route.meta.title as string) ?? '智慧鱼塘')
const pageSubtitle = computed(() => (route.meta.sub as string) ?? '')

const menuItems = computed<MenuItem[]>(() =>
  flattenMenu(isAdminArea.value ? adminMenu : farmMenu).map((item) => ({
    ...item,
    badge: item.path === '/alerts' || item.path === '/admin/alerts' ? ui.pendingAlerts : undefined,
  })),
)

const roleLabel = computed(() => (auth.isAdmin ? '平台管理员' : '养殖户'))

const weatherInfo = computed(() => {
  if (!weather.value) return null
  return { temp: weather.value.temperature, text: weather.value.text, icon: weather.value.icon }
})

// 指标数据
const metrics = computed(() => {
  if (!live.value) return []

  const doStatus = live.value.currentDo < live.value.thresholds.safetyFloor
    ? 'danger'
    : live.value.currentDo < live.value.thresholds.onThreshold
      ? 'warning'
      : 'good'

  return [
    { key: 'do', title: '溶解氧', icon: 'fish', value: live.value.currentDo.toFixed(2), unit: 'mg/L', status: doStatus },
    { key: 'temp', title: '水温', icon: 'thermometer-sun', value: live.value.temperature.toFixed(2), unit: '℃', status: 'good' },
    { key: 'ph', title: 'pH', icon: 'flask', value: live.value.ph.toFixed(2), unit: '', status: 'good' },
    { key: 'nh3', title: '氨氮', icon: 'droplet', value: live.value.ammonia.toFixed(3), unit: 'mg/L', status: 'good' },
  ]
})

// 当前位置
const location = computed(() => {
  if (!activePond.value) return '南昌市东湖区养殖塘'
  return `${activePond.value.addressRegion || '南昌市'}${activePond.value.addressCity || '东湖区'}养殖塘`
})

async function loadWeather() {
  if (!activeId.value) return
  weather.value = await weatherApi.current(activeId.value)
}

onMounted(async () => {
  if (isFarmArea.value) {
    await pondStore.load()
    realtime.start(activeId.value)
    await loadWeather()
  }
})
</script>

<template>
  <div class="reference-shell">
    <!-- 背景图 -->
    <div class="background-reference" />

    <!-- 侧边栏 -->
    <ReferenceSidebar
      :items="menuItems"
      :active-path="route.path"
      :collapsed="collapsed"
      @item-click="router.push($event.path)"
      @toggle-collapse="collapsed = !collapsed"
    />

    <!-- 主要内容区域 -->
    <div class="reference-main">
      <!-- 顶部栏 -->
      <ReferenceHeader
        :location="location"
        :weather="weatherInfo"
        :pending-alerts="pendingAlerts"
        :user-name="auth.displayName"
        :user-role="roleLabel"
      />

      <!-- 欢迎区域 -->
      <div v-if="isFarmArea" class="welcome-area">
        <h1 class="welcome-title">您好，{{ auth.displayName }}</h1>
        <p class="welcome-subtitle">欢迎使用 AquaGuard 智慧鱼塘管理平台</p>
      </div>

      <!-- 指标卡片区域 -->
      <div v-if="isFarmArea && metrics.length" class="metrics-grid">
        <MetricCard
          v-for="metric in metrics"
          :key="metric.key"
          :title="metric.title"
          :icon="metric.icon"
          :value="metric.value"
          :unit="metric.unit"
          :status="metric.status"
        />
      </div>

      <!-- 图表与控制区 -->
      <div v-if="isFarmArea" class="chart-control-area">
        <OxygenTrendChart
          class="trend-chart"
          :live-data="live"
        />
        <AeratorControl
          class="aerator-control"
          :live-data="live"
          :pond-name="activePond?.pondName"
        />
      </div>

      <!-- 视频与概览区 -->
      <div v-if="isFarmArea" class="video-overview-area">
        <PondVideo
          class="pond-video"
          :pond-id="activeId"
          :pond-name="activePond?.pondName"
        />
        <RecentAlerts
          class="recent-alerts"
        />
        <DailySummary
          class="daily-summary"
        />
      </div>

      <!-- 路由内容区（用于非首页页面） -->
      <div v-if="route.path !== '/overview' && route.path !== '/admin/overview'" class="route-content">
        <router-view />
      </div>

      <!-- 页脚 -->
      <footer class="reference-footer">
        <div class="footer-left">
          <span class="dot" :class="{ live: online }" />
          <span>{{ online ? '实时连接' : '离线' }}</span>
          <span v-if="live" class="mono">鱼塘时间 {{ clockTime(live.pondTime) }}</span>
        </div>
        <div class="footer-right">
          <span>AquaGuard · 智慧鱼塘</span>
          <span class="footer-version">v1.0 · 参考图设计</span>
        </div>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.reference-shell {
  position: relative;
  min-height: 100vh;
  display: flex;
}

.background-reference {
  position: fixed;
  inset: 0;
  background: url('/assets/background/pond-dashboard-background.png') center / cover fixed no-repeat;
  z-index: 0;
}

.reference-main {
  position: relative;
  z-index: 1;
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  margin-left: var(--sidebar-w);
  padding: 20px 24px 0;
  backdrop-filter: blur(4px);
}

/* 欢迎区域 */
.welcome-area {
  margin: 20px 0 30px;
  padding: 0 8px;
}

.welcome-title {
  font-size: 32px;
  font-weight: 700;
  color: var(--ink);
  margin: 0 0 6px;
  letter-spacing: -0.5px;
}

.welcome-subtitle {
  font-size: 16px;
  color: var(--ink-2);
  margin: 0;
}

/* 指标网格 */
.metrics-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 18px;
  margin-bottom: 30px;
}

/* 图表与控制区 */
.chart-control-area {
  display: grid;
  grid-template-columns: minmax(0, 2.2fr) minmax(0, 1fr);
  gap: 24px;
  margin-bottom: 30px;
}

.trend-chart,
.aerator-control {
  height: 100%;
  min-height: 380px;
}

/* 视频与概览区 */
.video-overview-area {
  display: grid;
  grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr) minmax(0, 1fr);
  gap: 24px;
  margin-bottom: 40px;
}

.pond-video,
.recent-alerts,
.daily-summary {
  height: 100%;
  min-height: 320px;
}

/* 路由内容区 */
.route-content {
  flex: 1;
  margin: 20px 0 40px;
  background: var(--glass);
  border: 1px solid var(--glass-border);
  border-radius: var(--radius);
  backdrop-filter: blur(14px) saturate(125%);
  padding: 24px;
}

/* 页脚 */
.reference-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 0 24px;
  margin-top: auto;
  border-top: 1px solid var(--border);
  font-size: 13px;
  color: var(--muted);
}

.footer-left,
.footer-right {
  display: flex;
  align-items: center;
  gap: 16px;
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--muted);
}

.dot.live {
  background: var(--success);
  box-shadow: 0 0 0 4px rgba(23, 167, 122, 0.15);
}

.footer-version {
  padding: 3px 10px;
  border-radius: 6px;
  background: var(--primary-soft);
  color: var(--primary-strong);
  font-size: 12px;
  font-weight: 500;
}

/* 响应式 */
@media (max-width: 1400px) {
  .metrics-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .chart-control-area {
    grid-template-columns: minmax(0, 1fr);
  }

  .video-overview-area {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .daily-summary {
    grid-column: span 2;
  }
}

@media (max-width: 960px) {
  .reference-main {
    margin-left: 0;
    padding: 16px;
  }

  .metrics-grid {
    grid-template-columns: 1fr;
  }

  .video-overview-area {
    grid-template-columns: 1fr;
  }

  .daily-summary {
    grid-column: auto;
  }

  .reference-footer {
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
  }
}
</style>

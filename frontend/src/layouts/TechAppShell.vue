<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { adminMenu, farmMenu } from '@/router/menu'
import { useAuthStore } from '@/stores/auth'
import { usePondStore } from '@/stores/pond'
import { useRealtimeStore } from '@/stores/realtime'
import { useUiStore } from '@/stores/ui'
import { formatDateTime } from '@/utils/format'

// 科技组件
import TechSidebar from '@/components/tech/TechSidebar.vue'
import TechHeader from '@/components/tech/TechHeader.vue'
import DataGlowCard from '@/components/tech/DataGlowCard.vue'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const pondStore = usePondStore()
const realtime = useRealtimeStore()
const ui = useUiStore()

const { ponds, activeId, activePond, hasActivePonds } = storeToRefs(pondStore)
const { data: live, online } = storeToRefs(realtime)

// 主题控制
const theme = ref<'tech'>('tech')
const sidebarCollapsed = ref(false)

// 页面标题
const pageTitle = computed(() => (route.meta.title as string) ?? '智慧鱼塘')
const pageSubtitle = computed(() => (route.meta.sub as string) ?? '')

// 菜单配置
const isAdminArea = computed(() => route.path.startsWith('/admin'))
const menuItems = computed(() => {
  const menu = isAdminArea.value ? adminMenu : farmMenu
  const items: any[] = []

  menu.forEach(group => {
    group.items.forEach(item => {
      items.push({
        ...item,
        group: group.title,
        badge: item.path === '/alerts' && ui.pendingAlerts > 0 ? ui.pendingAlerts : undefined
      })
    })
  })

  return items
})

// 实时数据
const realtimeData = computed(() => {
  if (!live.value) return null

  return {
    dissolvedOxygen: {
      value: live.value.dissolvedOxygen.toFixed(2),
      unit: 'mg/L',
      status: live.value.dissolvedOxygen >= 5 ? 'good' : live.value.dissolvedOxygen >= 4 ? 'warning' : 'danger'
    },
    temperature: {
      value: live.value.temperature.toFixed(2),
      unit: '°C',
      status: live.value.temperature >= 18 && live.value.temperature <= 32 ? 'good' : 'warning'
    },
    pH: {
      value: live.value.pH.toFixed(2),
      unit: '',
      status: live.value.pH >= 6.5 && live.value.pH <= 8.5 ? 'good' : 'warning'
    },
    ammonia: {
      value: live.value.ammoniaNitrogen.toFixed(3),
      unit: 'mg/L',
      status: live.value.ammoniaNitrogen <= 0.5 ? 'good' : 'warning'
    }
  }
})

// 用户信息
const userInfo = computed(() => ({
  name: auth.displayName || '用户',
  role: auth.isAdmin ? '平台管理员' : '养殖户',
  avatar: (auth.displayName || '用').slice(0, 1)
}))

// 事件处理
const handleMenuItemClick = (item: any) => {
  if (!item.disabled) {
    router.push(item.path)
  }
}

const handleTimeClick = () => {
  console.log('时间点击')
}

const handleWeatherClick = () => {
  console.log('天气点击')
}

const handleLocationClick = () => {
  console.log('位置点击')
}

const handleActionClick = (action: string) => {
  switch (action) {
    case 'refresh':
      realtime.refresh(activeId.value)
      break
    case 'notifications':
      router.push('/alerts')
      break
    case 'settings':
      router.push('/settings')
      break
    case 'user':
      // 打开用户菜单
      break
  }
}

const handleLogout = async () => {
  await auth.logout()
  realtime.reset()
  router.replace('/login')
}

// 切换池塘
const switchPond = async (pondId: number) => {
  pondStore.select(pondId)
  realtime.switchPond(pondId)
}

// 公告相关
const noticeList = computed(() => ui.notices)
const currentNoticeIndex = ref(0)
const currentNotice = computed(() => noticeList.value[currentNoticeIndex.value] || null)

const nextNotice = () => {
  if (noticeList.value.length > 1) {
    currentNoticeIndex.value = (currentNoticeIndex.value + 1) % noticeList.value.length
  }
}

const closeNotice = () => {
  if (currentNotice.value) {
    ui.dismissNotice(currentNotice.value.id)
    if (currentNoticeIndex.value >= noticeList.value.length) {
      currentNoticeIndex.value = 0
    }
  }
}

// 生命周期
onMounted(async () => {
  // 应用科技主题
  document.documentElement.setAttribute('data-theme', theme.value)

  // 加载数据
  await Promise.all([pondStore.load(), ui.loadNotices()])

  // 启动实时数据
  if (!isAdminArea.value) {
    realtime.start(activeId.value)
  }

  // 公告轮播
  const noticeTimer = setInterval(() => {
    if (noticeList.value.length > 1) {
      nextNotice()
    }
  }, 6000)

  // 告警轮询
  await ui.loadPendingAlerts()
  const alertTimer = setInterval(() => ui.loadPendingAlerts(), 30000)

  onBeforeUnmount(() => {
    clearInterval(noticeTimer)
    clearInterval(alertTimer)
    realtime.stop()
  })
})

// 监听路由变化
const routeWatcher = watch(
  () => route.path,
  (path) => {
    if (path.startsWith('/admin')) {
      realtime.stop()
    } else if (!realtime.running) {
      realtime.start(activeId.value)
    }
  }
)

onBeforeUnmount(() => {
  routeWatcher()
})

// 监听池塘变化
const pondWatcher = watch(
  () => pondStore.activeId,
  (id) => {
    if (!isAdminArea.value && id) {
      realtime.switchPond(id)
    }
  }
)

onBeforeUnmount(() => {
  pondWatcher()
})
</script>

<template>
  <div class="tech-app-shell" :data-theme="theme">
    <!-- 科技主题背景 -->
    <div class="tech-background">
      <div class="tech-grid"></div>
      <div class="tech-glow"></div>
    </div>

    <!-- 侧边栏 -->
    <TechSidebar
      :items="menuItems"
      :active-path="route.path"
      :collapsed="sidebarCollapsed"
      @item-click="handleMenuItemClick"
      @toggle-collapse="sidebarCollapsed = !sidebarCollapsed"
    />

    <!-- 主内容区 -->
    <div class="tech-main" :class="{ 'sidebar-collapsed': sidebarCollapsed }">
      <!-- 顶部栏 -->
      <TechHeader
        :title="pageTitle"
        :subtitle="pageSubtitle"
        @time-click="handleTimeClick"
        @weather-click="handleWeatherClick"
        @location-click="handleLocationClick"
        @action-click="handleActionClick"
      >
        <template v-if="!isAdminArea && ponds.length" #breadcrumb>
          <div class="pond-selector">
            <select :value="activeId ?? undefined" @change="(e) => switchPond(Number((e.target as HTMLSelectElement).value))">
              <option v-for="pond in ponds" :key="pond.id" :value="pond.id">
                {{ pond.pondName }}
              </option>
            </select>
          </div>
        </template>
      </TechHeader>

      <!-- 公告栏 -->
      <div v-if="currentNotice" class="tech-notice" :data-level="currentNotice.level">
        <div class="notice-content">
          <span class="notice-icon">📢</span>
          <span class="notice-title">{{ currentNotice.title }}</span>
          <span class="notice-text">{{ currentNotice.content }}</span>
        </div>
        <div class="notice-actions">
          <button v-if="noticeList.length > 1" class="notice-btn" @click="nextNotice">›</button>
          <button class="notice-btn" @click="closeNotice">✕</button>
        </div>
      </div>

      <!-- 实时数据卡片（只在养殖端显示） -->
      <div v-if="!isAdminArea && realtimeData" class="realtime-cards">
        <DataGlowCard
          title="溶氧"
          :value="realtimeData.dissolvedOxygen.value"
          unit="mg/L"
          icon="💧"
          :status="realtimeData.dissolvedOxygen.status"
          :trend="live?.trend?.do || 'stable'"
          glow
        />
        <DataGlowCard
          title="水温"
          :value="realtimeData.temperature.value"
          unit="°C"
          icon="🌡️"
          :status="realtimeData.temperature.status"
          :trend="live?.trend?.temp || 'stable'"
          glow
        />
        <DataGlowCard
          title="PH值"
          :value="realtimeData.pH.value"
          icon="🧪"
          :status="realtimeData.pH.status"
          :trend="live?.trend?.ph || 'stable'"
          glow
        />
        <DataGlowCard
          title="氨氮"
          :value="realtimeData.ammonia.value"
          unit="mg/L"
          icon="⚠️"
          :status="realtimeData.ammonia.status"
          :trend="live?.trend?.ammonia || 'stable'"
          glow
        />
      </div>

      <!-- 主内容 -->
      <main class="tech-content">
        <div v-if="route.meta.needsPond && !hasActivePonds" class="no-pond-state">
          <div class="no-pond-icon">🐟</div>
          <div class="no-pond-title">暂无可用鱼塘</div>
          <div class="no-pond-subtitle">请先创建或申请鱼塘</div>
          <button class="tech-button primary" @click="router.push('/ponds')">前往鱼塘管理</button>
        </div>

        <router-view v-else v-slot="{ Component }">
          <component :is="Component" :key="activePond?.id ?? 'none'" />
        </router-view>
      </main>

      <!-- 底部状态栏 -->
      <footer class="tech-footer">
        <div class="footer-left">
          <span class="status-dot" :class="{ online }"></span>
          <span class="status-text">{{ online ? '实时连接' : '离线状态' }}</span>
          <span class="update-time" v-if="live">
            最后更新: {{ formatDateTime(live.timestamp) }}
          </span>
        </div>
        <div class="footer-right">
          <span class="system-info">AquaGuard v1.0 · 智慧鱼塘管理系统</span>
          <button class="footer-btn" @click="handleLogout">退出登录</button>
        </div>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.tech-app-shell {
  position: relative;
  min-height: 100vh;
  display: flex;
  background: var(--tech-bg-primary);
  color: var(--tech-text-primary);
  overflow: hidden;
}

.tech-background {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  pointer-events: none;
  z-index: -1;
}

.tech-grid {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-image:
    linear-gradient(rgba(255, 255, 255, 0.03) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255, 255, 255, 0.03) 1px, transparent 1px);
  background-size: 50px 50px;
  opacity: 0.3;
}

.tech-glow {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 800px;
  height: 800px;
  background: radial-gradient(circle, rgba(14, 148, 136, 0.1) 0%, transparent 70%);
  transform: translate(-50%, -50%);
}

.tech-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  margin-left: 280px;
  transition: margin-left var(--tech-transition-normal);
}

.tech-main.sidebar-collapsed {
  margin-left: 72px;
}

.realtime-cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: var(--tech-space-lg);
  padding: var(--tech-space-lg) var(--tech-space-xl);
  background: rgba(255, 255, 255, 0.02);
  border-bottom: var(--tech-border-primary);
}

.tech-notice {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--tech-space-md) var(--tech-space-xl);
  background: rgba(46, 213, 115, 0.1);
  border-bottom: var(--tech-border-primary);
  font-size: 14px;
  animation: slide-in 0.3s ease;
}

.tech-notice[data-level="warn"] {
  background: rgba(255, 177, 66, 0.1);
}

.tech-notice[data-level="danger"] {
  background: rgba(255, 71, 87, 0.1);
}

.notice-content {
  display: flex;
  align-items: center;
  gap: var(--tech-space-sm);
  flex: 1;
  min-width: 0;
}

.notice-icon {
  font-size: 16px;
}

.notice-title {
  font-weight: 600;
  color: var(--tech-text-primary);
}

.notice-text {
  color: var(--tech-text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.notice-actions {
  display: flex;
  align-items: center;
  gap: var(--tech-space-sm);
}

.notice-btn {
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.05);
  border: var(--tech-border-primary);
  border-radius: var(--tech-radius-md);
  color: var(--tech-text-secondary);
  font-size: 14px;
  cursor: pointer;
  transition: all var(--tech-transition-fast);
}

.notice-btn:hover {
  background: rgba(255, 255, 255, 0.1);
  border-color: rgba(255, 255, 255, 0.2);
  color: var(--tech-text-primary);
}

.tech-content {
  flex: 1;
  padding: var(--tech-space-xl);
  overflow-y: auto;
  position: relative;
}

.no-pond-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 400px;
  text-align: center;
  gap: var(--tech-space-lg);
}

.no-pond-icon {
  font-size: 64px;
  opacity: 0.5;
}

.no-pond-title {
  font-size: 24px;
  font-weight: 600;
  color: var(--tech-text-primary);
}

.no-pond-subtitle {
  font-size: 16px;
  color: var(--tech-text-secondary);
}

.pond-selector {
  display: flex;
  align-items: center;
  gap: var(--tech-space-sm);
}

.pond-selector select {
  background: rgba(255, 255, 255, 0.05);
  border: var(--tech-border-primary);
  border-radius: var(--tech-radius-md);
  color: var(--tech-text-primary);
  padding: var(--tech-space-sm) var(--tech-space-md);
  font-size: 14px;
  cursor: pointer;
  transition: all var(--tech-transition-fast);
  min-width: 180px;
}

.pond-selector select:hover {
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(255, 255, 255, 0.2);
}

.pond-selector select:focus {
  outline: none;
  border-color: var(--tech-primary);
  box-shadow: 0 0 0 2px rgba(14, 148, 136, 0.2);
}

.tech-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--tech-space-md) var(--tech-space-xl);
  background: rgba(255, 255, 255, 0.02);
  border-top: var(--tech-border-primary);
  font-size: 12px;
  color: var(--tech-text-tertiary);
}

.footer-left {
  display: flex;
  align-items: center;
  gap: var(--tech-space-md);
}

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--tech-text-tertiary);
}

.status-dot.online {
  background: var(--tech-success);
  box-shadow: 0 0 8px var(--tech-success);
  animation: pulse 2s infinite;
}

.status-text {
  color: var(--tech-text-secondary);
}

.update-time {
  color: var(--tech-text-tertiary);
}

.footer-right {
  display: flex;
  align-items: center;
  gap: var(--tech-space-lg);
}

.system-info {
  font-family: var(--tech-font-mono);
  letter-spacing: 0.5px;
}

.footer-btn {
  background: rgba(255, 255, 255, 0.05);
  border: var(--tech-border-primary);
  border-radius: var(--tech-radius-md);
  color: var(--tech-text-secondary);
  padding: var(--tech-space-xs) var(--tech-space-md);
  font-size: 12px;
  cursor: pointer;
  transition: all var(--tech-transition-fast);
}

.footer-btn:hover {
  background: rgba(255, 255, 255, 0.1);
  border-color: rgba(255, 255, 255, 0.2);
  color: var(--tech-text-primary);
}

@keyframes slide-in {
  from {
    opacity: 0;
    transform: translateY(-10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes pulse {
  0%, 100% {
    opacity: 1;
  }
  50% {
    opacity: 0.5;
  }
}

/* 响应式设计 */
@media (max-width: 1200px) {
  .realtime-cards {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (max-width: 992px) {
  .tech-main {
    margin-left: 0 !important;
  }

  .tech-sidebar {
    position: fixed;
    left: -100%;
    z-index: 1000;
    transition: left var(--tech-transition-normal);
  }

  .tech-sidebar.show-mobile {
    left: 0;
  }

  .tech-main.sidebar-collapsed {
    margin-left: 0;
  }

  .realtime-cards {
    grid-template-columns: 1fr;
    padding: var(--tech-space-md);
  }

  .tech-content {
    padding: var(--tech-space-lg);
  }
}

@media (max-width: 768px) {
  .tech-header {
    flex-direction: column;
    gap: var(--tech-space-md);
    padding: var(--tech-space-md);
  }

  .tech-footer {
    flex-direction: column;
    gap: var(--tech-space-md);
    text-align: center;
  }

  .realtime-cards {
    gap: var(--tech-space-md);
  }

  .tech-notice {
    flex-direction: column;
    gap: var(--tech-space-md);
    text-align: center;
  }

  .notice-content {
    flex-direction: column;
    gap: var(--tech-space-xs);
  }
}
</style>
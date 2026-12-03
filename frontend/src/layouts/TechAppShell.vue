<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import { usePondStore } from '@/stores/pond'
import { useRealtimeStore } from '@/stores/realtime'
import { useUiStore } from '@/stores/ui'
import { getTechMenu } from '@/router/tech-menu'
import { clockTime } from '@/utils/format'
import { weatherApi } from '@/api/weather'
import type { Weather } from '@/api/types'
import type { MenuItem } from '@/router/menu'
import TechSidebar from '@/components/tech/TechSidebar.vue'
import TechHeader from '@/components/tech/TechHeader.vue'
import DataGlowCard from '@/components/tech/DataGlowCard.vue'
import NoPondState from '@/components/base/NoPondState.vue'
import ProfileDrawer from '@/components/base/ProfileDrawer.vue'
import AgentFab from '@/components/base/AgentFab.vue'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const pondStore = usePondStore()
const realtime = useRealtimeStore()
const ui = useUiStore()

const { ponds, activeId, activePond, hasActivePonds } = storeToRefs(pondStore)
const { data: live, online } = storeToRefs(realtime)

const collapsed = ref(false)
const profileOpen = ref(false)
const weather = ref<Weather | null>(null)

const isAdminArea = computed(() => route.path.startsWith('/admin'))
const isFarmArea = computed(() => !isAdminArea.value && route.path !== '/screen')
const needsPond = computed(() => route.meta.needsPond === true)

const pageTitle = computed(() => (route.meta.title as string) ?? '智慧鱼塘')
const pageSubtitle = computed(() => (route.meta.sub as string) ?? '')

const menuItems = computed<MenuItem[]>(() =>
  getTechMenu(isAdminArea.value).flatMap((group) =>
    group.items.map((item) => ({
      ...item,
      group: group.title,
      badge: item.path === '/alerts' || item.path === '/admin/alerts' ? ui.pendingAlerts : undefined,
    })),
  ),
)

const roleLabel = computed(() => (auth.isAdmin ? '平台管理员' : '养殖户'))

const locationInfo = computed(() => {
  const pond = activePond.value
  if (!pond) return null
  return { city: pond.addressRegion ?? '未设置地区', district: '', farm: pond.pondName }
})

const weatherInfo = computed(() => {
  if (!weather.value) return null
  return {
    temp: weather.value.temperature,
    text: weather.value.text,
    icon: weather.value.icon,
  }
})

/* ---------------- 实时指标 ---------------- */
const metrics = computed(() => {
  const data = live.value
  if (!data) return []

  const floor = data.thresholds.safetyFloor
  const doStatus = data.currentDo < floor ? 'danger' : data.currentDo < data.thresholds.onThreshold ? 'warning' : 'good'
  const tempStatus = data.temperatureStatus.status === 'normal' ? 'good' : 'warning'
  const phStatus = data.phStatus.statusCode === 'normal' ? 'good' : 'warning'

  return [
    { key: 'do', title: '溶解氧', value: data.currentDo.toFixed(2), unit: 'mg/L', status: doStatus },
    { key: 'temp', title: '水温', value: data.temperature.toFixed(1), unit: '℃', status: tempStatus },
    { key: 'ph', title: 'pH', value: data.ph.toFixed(2), unit: '', status: phStatus },
    { key: 'nh3', title: '氨氮', value: data.ammonia.toFixed(3), unit: 'mg/L', status: 'good' },
  ] as const
})

/* ---------------- 公告轮播 ---------------- */
const dismissed = ref<number[]>([])
const noticeList = computed(() => ui.notices.filter((item) => !dismissed.value.includes(item.id)))
const noticeIndex = ref(0)
const noticePaused = ref(false)
const currentNotice = computed(
  () => noticeList.value[Math.min(noticeIndex.value, noticeList.value.length - 1)] ?? null,
)

function nextNotice() {
  const total = noticeList.value.length
  if (total > 1) noticeIndex.value = (noticeIndex.value + 1) % total
}

function closeNotice() {
  const current = currentNotice.value
  if (!current) return
  dismissed.value = [...dismissed.value, current.id]
  noticeIndex.value = 0
}

/* ---------------- 交互 ---------------- */
function activate(path: string) {
  router.push(path)
}

function switchPond(event: Event) {
  const id = Number((event.target as HTMLSelectElement).value)
  pondStore.select(id)
  realtime.switchPond(id)
}

async function loadWeather() {
  weather.value = await weatherApi.current(activeId.value)
}

async function handleLogout() {
  await auth.logout()
  realtime.reset()
  router.replace('/login')
}

/* ---------------- 生命周期 ---------------- */
let noticeTimer: number | undefined
let alertTimer: number | undefined

onMounted(async () => {
  await Promise.all([pondStore.load(), ui.loadNotices()])
  await ui.loadPendingAlerts()

  if (isFarmArea.value) {
    realtime.start(activeId.value)
    void loadWeather()
  }

  noticeTimer = window.setInterval(() => {
    if (!noticePaused.value) nextNotice()
  }, 6000)
  alertTimer = window.setInterval(() => void ui.loadPendingAlerts(), 30000)
})

onBeforeUnmount(() => {
  realtime.stop()
  if (noticeTimer) window.clearInterval(noticeTimer)
  if (alertTimer) window.clearInterval(alertTimer)
})

watch(
  () => route.path,
  (path) => {
    if (path.startsWith('/admin')) {
      realtime.stop()
      return
    }
    if (!realtime.running) realtime.start(activeId.value)
  },
)

watch(
  () => pondStore.activeId,
  (id) => {
    if (!isFarmArea.value || !id) return
    realtime.switchPond(id)
    void loadWeather()
  },
)
</script>

<template>
  <div class="shell">
    <TechSidebar
      :items="menuItems"
      :active-path="route.path"
      :collapsed="collapsed"
      @item-click="activate($event.path)"
      @toggle-collapse="collapsed = !collapsed"
    />

    <div class="main" :class="{ 'is-collapsed': collapsed }">
      <TechHeader
        :title="pageTitle"
        :subtitle="pageSubtitle"
        :location="isFarmArea ? locationInfo : null"
        :weather="isFarmArea ? weatherInfo : null"
        :pending-alerts="ui.pendingAlerts"
        :user-name="auth.displayName"
        :user-role="roleLabel"
        @refresh="realtime.refresh(activeId)"
        @alerts="activate(isAdminArea ? '/admin/alerts' : '/alerts')"
        @settings="activate(isAdminArea ? '/admin/settings' : '/settings')"
        @user="profileOpen = true"
      >
        <template v-if="isFarmArea && ponds.length" #leading>
          <div class="pond-picker">
            <span class="picker-icon">🐟</span>
            <select :value="activeId ?? undefined" @change="switchPond">
              <option v-for="pond in ponds" :key="pond.id" :value="pond.id">
                {{ pond.pondName }}
              </option>
            </select>
            <span class="link-state" :class="{ live: online }">{{ online ? '实时' : '离线' }}</span>
          </div>
        </template>
      </TechHeader>

      <div
        v-if="currentNotice"
        class="notice"
        :data-level="currentNotice.level"
        @mouseenter="noticePaused = true"
        @mouseleave="noticePaused = false"
      >
        <span class="notice-icon">📢</span>
        <strong class="notice-title">{{ currentNotice.title }}</strong>
        <span class="notice-text">{{ currentNotice.content }}</span>
        <button v-if="noticeList.length > 1" class="notice-btn" title="下一条" @click="nextNotice">›</button>
        <button class="notice-btn" title="关闭" @click="closeNotice">✕</button>
      </div>

      <section v-if="isFarmArea && metrics.length" class="metric-row">
        <DataGlowCard
          v-for="metric in metrics"
          :key="metric.key"
          :title="metric.title"
          :value="metric.value"
          :unit="metric.unit"
          :status="metric.status"
          compact
        />
      </section>

      <main class="content">
        <NoPondState v-if="needsPond && !hasActivePonds" />
        <router-view v-else v-slot="{ Component }">
          <component :is="Component" :key="activePond?.id ?? 'none'" />
        </router-view>
      </main>

      <footer class="foot">
        <div class="foot-left">
          <span class="dot" :class="{ live: online }" />
          <span>{{ online ? '实时连接' : '离线' }}</span>
          <span v-if="live" class="mono">鱼塘时间 {{ clockTime(live.pondTime) }}</span>
        </div>
        <div class="foot-right">
          <span class="mono">AquaGuard · 智慧鱼塘</span>
          <button class="foot-btn" @click="handleLogout">退出登录</button>
        </div>
      </footer>
    </div>

    <ProfileDrawer v-model="profileOpen" />
    <AgentFab v-if="!auth.isAdmin" />
  </div>
</template>

<style scoped>
.shell {
  display: flex;
  min-height: 100vh;
  background: var(--tech-bg-primary);
  color: var(--tech-text-primary);
}

.main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  margin-left: 280px;
  transition: margin-left var(--tech-transition-normal);
}

.main.is-collapsed {
  margin-left: 72px;
}

.pond-picker {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 34px;
  padding: 0 12px;
  border-radius: var(--tech-radius-md);
  border: var(--tech-border-primary);
  background: rgba(255, 255, 255, 0.04);
}

.picker-icon {
  font-size: 14px;
}

.pond-picker select {
  max-width: 200px;
  border: none;
  background: transparent;
  color: var(--tech-text-primary);
  font-family: inherit;
  font-size: 13px;
  outline: none;
  cursor: pointer;
}

.pond-picker select option {
  background: #12222b;
  color: #fff;
}

.link-state {
  padding: 1px 7px;
  border-radius: 9px;
  font-size: 10.5px;
  color: var(--tech-text-tertiary);
  background: rgba(255, 255, 255, 0.06);
}

.link-state.live {
  color: var(--tech-success);
  background: rgba(0, 214, 143, 0.12);
}

.notice {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px var(--tech-space-xl);
  font-size: 13px;
  color: var(--tech-text-secondary);
  background: rgba(46, 213, 115, 0.07);
  border-bottom: var(--tech-border-primary);
}

.notice[data-level='warn'] {
  background: rgba(255, 177, 66, 0.08);
}

.notice[data-level='danger'] {
  background: rgba(255, 71, 87, 0.08);
}

.notice-icon {
  font-size: 13px;
}

.notice-title {
  color: var(--tech-text-primary);
  white-space: nowrap;
}

.notice-text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.notice-btn {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border: none;
  border-radius: var(--tech-radius-sm);
  background: rgba(255, 255, 255, 0.06);
  color: var(--tech-text-secondary);
  font-size: 12px;
  cursor: pointer;
  transition: background var(--tech-transition-fast);
}

.notice-btn:hover {
  background: rgba(255, 255, 255, 0.14);
  color: var(--tech-text-primary);
}

.metric-row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--tech-space-md);
  padding: var(--tech-space-lg) var(--tech-space-xl) 0;
}

.content {
  flex: 1;
  padding: var(--tech-space-lg) var(--tech-space-xl) var(--tech-space-xl);
  min-width: 0;
}

.foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--tech-space-md);
  padding: 10px var(--tech-space-xl);
  border-top: var(--tech-border-primary);
  font-size: 11.5px;
  color: var(--tech-text-tertiary);
}

.foot-left,
.foot-right {
  display: flex;
  align-items: center;
  gap: var(--tech-space-md);
}

.dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--tech-text-muted);
}

.dot.live {
  background: var(--tech-success);
  box-shadow: 0 0 8px var(--tech-success);
}

.mono {
  font-family: var(--tech-font-mono);
}

.foot-btn {
  padding: 3px 10px;
  border-radius: var(--tech-radius-sm);
  border: var(--tech-border-primary);
  background: rgba(255, 255, 255, 0.04);
  color: var(--tech-text-secondary);
  font-family: inherit;
  font-size: 11.5px;
  cursor: pointer;
  transition: all var(--tech-transition-fast);
}

.foot-btn:hover {
  background: rgba(255, 255, 255, 0.1);
  color: var(--tech-text-primary);
}

@media (max-width: 1200px) {
  .metric-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 960px) {
  .shell {
    flex-direction: column;
  }

  .main,
  .main.is-collapsed {
    margin-left: 0;
  }
}

@media (max-width: 720px) {
  .metric-row {
    grid-template-columns: 1fr;
    padding: var(--tech-space-md) var(--tech-space-md) 0;
  }

  .content {
    padding: var(--tech-space-md);
  }

  .notice {
    padding: 8px var(--tech-space-md);
    flex-wrap: wrap;
  }

  .foot {
    flex-direction: column;
    align-items: flex-start;
    padding: 10px var(--tech-space-md);
  }
}
</style>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useAuthStore } from '@/stores/auth'
import { usePondStore } from '@/stores/pond'
import { useRealtimeStore } from '@/stores/realtime'
import { useUiStore } from '@/stores/ui'
import { useNavigation } from '@/composables/useNavigation'
import { adminMenu, farmMenu, flattenMenu, type MenuItem } from '@/router/menu'
import { weatherApi } from '@/api/weather'
import { clockTime } from '@/utils/format'
import type { Weather } from '@/api/types'
import AppIcon from '@/components/base/AppIcon.vue'
import TechSidebar from '@/components/tech/TechSidebar.vue'
import TechHeader from '@/components/tech/TechHeader.vue'
import BackgroundArt from '@/components/tech/BackgroundArt.vue'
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
const { activate } = useNavigation()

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
    <BackgroundArt />

    <TechSidebar
      :items="menuItems"
      :active-path="route.path"
      :collapsed="collapsed"
      @item-click="activate($event.path)"
      @toggle-collapse="collapsed = !collapsed"
    />

    <div class="main">
      <TechHeader
        :title="pageTitle"
        :subtitle="pageSubtitle"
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
          <label class="pond-picker">
            <AppIcon name="waves" :size="17" />
            <select :value="activeId ?? undefined" @change="switchPond">
              <option v-for="pond in ponds" :key="pond.id" :value="pond.id">
                {{ pond.pondName }}
              </option>
            </select>
            <span class="link-state" :class="{ live: online }">
              {{ online ? '实时' : '离线' }}
            </span>
          </label>
        </template>
      </TechHeader>

      <div
        v-if="currentNotice"
        class="notice"
        :data-level="currentNotice.level"
        @mouseenter="noticePaused = true"
        @mouseleave="noticePaused = false"
      >
        <AppIcon class="notice-icon" name="megaphone" :size="17" />
        <strong class="notice-title">{{ currentNotice.title }}</strong>
        <span class="notice-text">{{ currentNotice.content }}</span>
        <button v-if="noticeList.length > 1" type="button" class="notice-btn" @click="nextNotice">
          <AppIcon name="chevron" :size="14" />
        </button>
        <button type="button" class="notice-btn" @click="closeNotice">
          <AppIcon name="close" :size="14" />
        </button>
      </div>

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
          <span>AquaGuard · 智慧鱼塘</span>
          <button type="button" class="foot-btn" @click="handleLogout">退出登录</button>
        </div>
      </footer>
    </div>

    <ProfileDrawer v-model="profileOpen" />
    <AgentFab v-if="!auth.isAdmin" />
  </div>
</template>

<style scoped>
.shell {
  position: relative;
  display: flex;
  min-height: 100vh;
  color: var(--ink);
}

.main {
  position: relative;
  z-index: 1;
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

/* ---------- 塘口切换 ---------- */
.pond-picker {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 42px;
  padding: 0 13px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: rgba(255, 255, 255, 0.7);
  color: var(--primary-strong);
  flex-shrink: 0;
}

.pond-picker select {
  max-width: 190px;
  border: none;
  background: transparent;
  color: var(--ink);
  font-family: inherit;
  font-size: 14px;
  font-weight: 600;
  outline: none;
  cursor: pointer;
}

.link-state {
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--muted);
  background: var(--surface-3);
}

.link-state.live {
  color: var(--success);
  background: var(--success-soft);
}

/* ---------- 公告 ---------- */
.notice {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 16px 24px 0;
  padding: 11px 16px;
  border-radius: var(--radius-md);
  border: 1px solid rgba(11, 145, 205, 0.18);
  background: rgba(226, 243, 251, 0.9);
  font-size: 14px;
  color: var(--ink-2);
}

.notice[data-level='warn'] {
  border-color: rgba(217, 138, 16, 0.25);
  background: var(--warning-soft);
}

.notice-icon {
  color: var(--primary);
  flex-shrink: 0;
}

.notice-title {
  color: var(--ink);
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
  width: 26px;
  height: 26px;
  flex-shrink: 0;
  border: none;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.7);
  color: var(--ink-2);
  cursor: pointer;
  transition: background var(--tech-transition-fast);
}

.notice-btn:hover {
  background: #fff;
  color: var(--primary-strong);
}

.content {
  flex: 1;
  padding: 16px 24px 24px;
  min-width: 0;
}

/* ---------- 状态栏 ---------- */
.foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 24px;
  border-top: 1px solid var(--border);
  font-size: 13px;
  color: var(--muted);
}

.foot-left,
.foot-right {
  display: flex;
  align-items: center;
  gap: 12px;
}

.dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--muted);
}

.dot.live {
  background: var(--success);
  box-shadow: 0 0 0 3px rgba(23, 166, 115, 0.15);
}

.mono {
  font-family: var(--font-mono);
}

.foot-btn {
  padding: 4px 12px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: rgba(255, 255, 255, 0.7);
  color: var(--ink-2);
  font-family: inherit;
  font-size: 13px;
  cursor: pointer;
  transition: all var(--tech-transition-fast);
}

.foot-btn:hover {
  background: #fff;
  border-color: var(--border-strong);
  color: var(--ink);
}

@media (max-width: 960px) {
  .shell {
    flex-direction: column;
  }

  .notice {
    margin: 12px 16px 0;
  }

  .content {
    padding: 12px 16px 20px;
  }

  .foot {
    padding: 12px 16px;
  }
}

@media (max-width: 620px) {
  .notice-text {
    display: none;
  }

  .foot {
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }
}
</style>

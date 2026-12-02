<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { adminMenu, farmMenu } from '@/router/menu'
import { useAuthStore } from '@/stores/auth'
import { usePondStore } from '@/stores/pond'
import { useRealtimeStore } from '@/stores/realtime'
import { useUiStore } from '@/stores/ui'
import { clockTime } from '@/utils/format'
import AppIcon from '@/components/base/AppIcon.vue'
import NoPondState from '@/components/base/NoPondState.vue'
import ProfileDrawer from '@/components/base/ProfileDrawer.vue'
import AgentFab from '@/components/base/AgentFab.vue'
import WeatherChip from '@/components/base/WeatherChip.vue'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const pondStore = usePondStore()
const realtime = useRealtimeStore()
const ui = useUiStore()

const { ponds, activeId, activePond, hasActivePonds } = storeToRefs(pondStore)
const { data: live, online } = storeToRefs(realtime)

const isAdminArea = computed(() => route.path.startsWith('/admin'))
const menu = computed(() => (isAdminArea.value ? adminMenu : farmMenu))
const isFarmArea = computed(() => !isAdminArea.value && route.path !== '/screen')

const title = computed(() => (route.meta.title as string) ?? '')
const sub = computed(() => (route.meta.sub as string) ?? '')
const initial = computed(() => (auth.displayName || 'A').slice(0, 1).toUpperCase())
const roleLabel = computed(() => (auth.isAdmin ? '平台管理员' : '养殖户'))
const pondClock = computed(() => (live.value ? clockTime(live.value.pondTime) : '—'))
const profileOpen = ref(false)

/* ---------------- 公告轮播 ----------------
 * 多条公告自动轮播；鼠标悬停暂停，可左右切换或单条关闭（关闭只影响本次会话）。 */
const dismissedNotices = ref<number[]>([])
const noticeList = computed(() => ui.notices.filter((item) => !dismissedNotices.value.includes(item.id)))
const noticeIndex = ref(0)
const noticePaused = ref(false)
const currentNotice = computed(
  () => noticeList.value[Math.min(noticeIndex.value, noticeList.value.length - 1)] ?? null,
)

function nextNotice() {
  const total = noticeList.value.length
  if (total > 1) noticeIndex.value = (noticeIndex.value + 1) % total
}

function prevNotice() {
  const total = noticeList.value.length
  if (total > 1) noticeIndex.value = (noticeIndex.value - 1 + total) % total
}

function closeNotice() {
  const current = currentNotice.value
  if (!current) return
  dismissedNotices.value = [...dismissedNotices.value, current.id]
  noticeIndex.value = 0
}

watch(noticeList, (list) => {
  if (noticeIndex.value >= list.length) noticeIndex.value = 0
})

let noticeTimer: number | undefined
let alertTimer: number | undefined

/** 依赖"当前塘口"的页面；没有可用塘口时统一显示空状态 */
const needsPond = computed(() => route.meta.needsPond === true)

/* 侧栏分组折叠：点标题收起/展开，状态记在 localStorage */
const GROUP_KEY = 'aquaguard.nav.collapsed'
const collapsedGroups = ref<string[]>(readCollapsedGroups())
function readCollapsedGroups(): string[] {
  try {
    const raw = localStorage.getItem(GROUP_KEY)
    return raw ? (JSON.parse(raw) as string[]) : []
  } catch {
    return []
  }
}
function isCollapsed(title: string) {
  return collapsedGroups.value.includes(title)
}
function toggleGroup(title: string) {
  collapsedGroups.value = isCollapsed(title)
    ? collapsedGroups.value.filter((item) => item !== title)
    : [...collapsedGroups.value, title]
  try {
    localStorage.setItem(GROUP_KEY, JSON.stringify(collapsedGroups.value))
  } catch {
    /* 隐私模式忽略 */
  }
}

/** 有未确认告警时，「告警中心」整行标红 */
function isAlertItem(path: string) {
  return path === '/alerts' && ui.pendingAlerts > 0
}

function activate(path: string) {
  router.push(path)
  ui.toggleSidebar(false)
}

async function switchPond(event: Event) {
  const id = Number((event.target as HTMLSelectElement).value)
  pondStore.select(id)
  realtime.switchPond(id)
}

async function handleLogout() {
  await auth.logout()
  realtime.reset()
  router.replace('/login')
}

function toggleSidebar() {
  ui.toggleSidebar()
}

onMounted(async () => {
  await Promise.all([pondStore.load(), ui.loadNotices()])
  noticeTimer = window.setInterval(() => {
    if (!noticePaused.value) nextNotice()
  }, 6000)

  await ui.loadPendingAlerts()
  alertTimer = window.setInterval(() => ui.loadPendingAlerts(), 30000)
  if (isFarmArea.value) realtime.start(activeId.value)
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
    // 从管理端回到养殖端时数据还在，但轮询已停，需要重新拉起
    if (!realtime.running) realtime.start(activeId.value)
  },
)

watch(
  () => pondStore.activeId,
  (id) => {
    if (isFarmArea.value && id) realtime.switchPond(id)
  },
)
</script>

<template>
  <div class="shell">
    <aside class="sidebar" :class="{ 'is-open': ui.sidebarOpen }">
      <div class="brand">
        <img class="brand-mark" src="/assets/aquaguard-mark.svg" alt="AquaGuard" />
        <div>
          <div class="brand-name">AquaGuard</div>
          <div class="brand-sub">鱼塘溶氧管理</div>
        </div>
      </div>

      <nav class="nav">
        <div
          v-for="group in menu"
          :key="group.title"
          class="nav-group"
          :class="{ 'is-collapsed': isCollapsed(group.title) }"
        >
          <button
            type="button"
            class="nav-group-title"
            :aria-expanded="!isCollapsed(group.title)"
            @click="toggleGroup(group.title)"
          >
            <span>{{ group.title }}</span>
            <AppIcon class="nav-caret" name="chevron" :size="12" />
          </button>
          <div class="nav-items">
            <a
              v-for="item in group.items"
              :key="item.path"
              class="nav-link"
              :class="{ 'is-active': route.path === item.path, 'is-alert': isAlertItem(item.path) }"
              @click="activate(item.path)"
            >
              <AppIcon :name="item.icon" />
              <span>{{ item.label }}</span>
              <span v-if="isAlertItem(item.path)" class="nav-badge">{{ ui.pendingAlerts > 99 ? '99+' : ui.pendingAlerts }}</span>
            </a>
          </div>
        </div>
      </nav>

      <div class="sidebar-foot">
        <button class="user-card" type="button" title="查看个人信息" @click="profileOpen = true">
          <div class="avatar">{{ initial }}</div>
          <div class="grow" style="min-width: 0">
            <div class="truncate strong" style="font-size: 13px">{{ auth.displayName }}</div>
            <div class="small muted">{{ roleLabel }}</div>
          </div>
          <AppIcon name="chevron" class="user-card-arrow" :size="13" />
        </button>
        <button class="btn btn-ghost btn-sm" title="退出登录" @click="handleLogout">
          <AppIcon name="logout" />
        </button>
      </div>

    </aside>

    <div v-if="ui.sidebarOpen" class="sidebar-mask" @click="ui.toggleSidebar(false)" />

    <div class="main">
      <header class="topbar">
        <button class="btn btn-ghost btn-sm menu-btn" @click="toggleSidebar">
          <AppIcon name="list" />
        </button>

        <div v-if="isFarmArea && ponds.length" class="pond-picker">
          <AppIcon name="waves" :size="14" />
          <select :value="activeId ?? undefined" @change="switchPond">
            <option v-for="pond in ponds" :key="pond.id" :value="pond.id">
              {{ pond.pondName }}
            </option>
          </select>
        </div>

        <div class="grow" />

        <WeatherChip v-if="isFarmArea" :pond-id="activeId" />

        <div v-if="isFarmArea" class="row small muted hide-sm">
          <span class="pill" :data-tone="online ? 'success' : 'danger'">
            <i class="dot" :class="{ 'is-live': online }" />
            {{ online ? '实时' : '离线' }}
          </span>
          <span class="mono">{{ pondClock }}</span>
        </div>

        <button
          class="btn btn-ghost btn-sm"
          title="立即刷新"
          :disabled="!isFarmArea"
          @click="realtime.refresh(activeId)"
        >
          <AppIcon name="refresh" />
        </button>

        <button class="btn btn-ghost btn-sm" title="数据大屏" @click="activate('/screen')">
          <AppIcon name="monitor" />
        </button>
      </header>

      <div
        v-if="currentNotice"
        class="notice"
        :data-tone="currentNotice.level"
        @mouseenter="noticePaused = true"
        @mouseleave="noticePaused = false"
      >
        <AppIcon name="megaphone" :size="14" />
        <strong>{{ currentNotice.title }}</strong>
        <span :key="currentNotice.id" class="truncate grow notice-text">{{ currentNotice.content }}</span>

        <div v-if="noticeList.length > 1" class="notice-nav">
          <button class="notice-arrow" title="上一条" @click="prevNotice">
            <AppIcon name="chevron" class="flip" :size="12" />
          </button>
          <span class="notice-dots">
            <i
              v-for="(item, index) in noticeList"
              :key="item.id"
              :class="{ 'is-active': index === noticeIndex }"
              @click="noticeIndex = index"
            />
          </span>
          <button class="notice-arrow" title="下一条" @click="nextNotice">
            <AppIcon name="chevron" :size="12" />
          </button>
        </div>

        <button class="btn btn-ghost btn-sm" title="关闭这条" @click="closeNotice">
          <AppIcon name="close" :size="13" />
        </button>
      </div>

      <main class="content">
        <div class="page-head">
          <div>
            <h1 class="page-title">{{ title }}</h1>
            <p v-if="sub" class="page-sub">{{ sub }}</p>
          </div>
          <div class="row wrap">
            <slot name="actions" />
          </div>
        </div>

        <NoPondState v-if="needsPond && !hasActivePonds" />
        <router-view v-else v-slot="{ Component }">
          <component :is="Component" :key="activePond?.id ?? 'none'" />
        </router-view>
      </main>
    </div>

    <!-- 固定层放在 shell 末尾：侧栏在窄屏有 transform，会把 fixed 子元素一起拽走 -->
    <ProfileDrawer v-model="profileOpen" />
    <AgentFab v-if="!auth.isAdmin" />
  </div>
</template>

<style scoped>
.nav-group {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.menu-btn {
  display: none;
}

.pond-picker {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 10px;
  border-radius: var(--radius-sm);
  background: var(--surface);
  border: 1px solid var(--border-strong);
  color: var(--ink-2);
}

.pond-picker select {
  border: none;
  background: transparent;
  outline: none;
  font-size: 13px;
  max-width: 220px;
  cursor: pointer;
}

.notice {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 28px;
  font-size: 13px;
  background: var(--info-soft);
  color: var(--info);
  border-bottom: 1px solid var(--border);
}

.notice[data-tone='warn'] {
  background: var(--warning-soft);
  color: var(--warning);
}

/* 公告轮播：切条时淡入，右侧箭头 + 圆点 */
.notice-text {
  animation: notice-in 0.32s ease;
}

@keyframes notice-in {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

.notice-nav {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 0 0 auto;
}

.notice-arrow {
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  border: none;
  border-radius: 50%;
  background: none;
  color: inherit;
  opacity: 0.65;
  cursor: pointer;
  transition: opacity 0.15s, background 0.15s;
}

.notice-arrow:hover {
  opacity: 1;
  background: rgba(255, 255, 255, 0.5);
}

.notice-arrow .flip {
  transform: rotate(90deg);
}

.notice-dots {
  display: flex;
  align-items: center;
  gap: 4px;
}

.notice-dots i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  opacity: 0.32;
  cursor: pointer;
  transition: opacity 0.2s, width 0.2s;
}

.notice-dots i.is-active {
  opacity: 1;
  width: 14px;
  border-radius: 3px;
}

.sidebar-mask {
  position: fixed;
  inset: 0;
  background: rgba(13, 43, 49, 0.32);
  z-index: 40;
}

@media (max-width: 860px) {
  .menu-btn {
    display: inline-flex;
  }
  .sidebar {
    position: fixed;
    z-index: 50;
    left: 0;
    top: 0;
    transform: translateX(-100%);
    transition: transform 0.2s ease;
    box-shadow: var(--shadow-md);
  }
  .sidebar.is-open {
    transform: none;
  }
  .hide-sm {
    display: none;
  }
  .notice {
    padding: 9px 16px;
  }
}
</style>

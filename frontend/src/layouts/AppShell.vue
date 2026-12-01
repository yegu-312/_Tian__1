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
const notice = computed(() => ui.notices[0] ?? null)
const noticeClosed = ref(false)
const profileOpen = ref(false)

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
  if (isFarmArea.value) realtime.start(activeId.value)
})

onBeforeUnmount(() => realtime.stop())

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
        <div class="brand-mark"><AppIcon name="waves" :size="18" /></div>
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
              :class="{ 'is-active': route.path === item.path }"
              @click="activate(item.path)"
            >
              <AppIcon :name="item.icon" />
              <span>{{ item.label }}</span>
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

      <ProfileDrawer v-model="profileOpen" />
      <AgentFab v-if="!auth.isAdmin" />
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

      <div v-if="notice && !noticeClosed" class="notice" :data-tone="notice.level">
        <AppIcon name="megaphone" :size="14" />
        <strong>{{ notice.title }}</strong>
        <span class="truncate grow">{{ notice.content }}</span>
        <button class="btn btn-ghost btn-sm" @click="noticeClosed = true">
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

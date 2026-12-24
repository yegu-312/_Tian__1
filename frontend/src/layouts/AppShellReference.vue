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

import ReferenceSidebar from '@/components/reference/ReferenceSidebar.vue'
import ReferenceHeader from '@/components/reference/ReferenceHeader.vue'
import NoPondState from '@/components/base/NoPondState.vue'
import ProfileDrawer from '@/components/base/ProfileDrawer.vue'
import AgentFab from '@/components/base/AgentFab.vue'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const pondStore = usePondStore()
const realtime = useRealtimeStore()
const ui = useUiStore()
const { activate } = useNavigation()

const { ponds, activeId, activePond, hasActivePonds } = storeToRefs(pondStore)
const { data: live, online } = storeToRefs(realtime)

const collapsed = ref(false)
const profileOpen = ref(false)
const weather = ref<Weather | null>(null)

const isAdminArea = computed(() => route.path.startsWith('/admin'))
const isFarmArea = computed(() => !isAdminArea.value && route.path !== '/screen')
const needsPond = computed(() => route.meta.needsPond === true)

const menuItems = computed<MenuItem[]>(() =>
  flattenMenu(isAdminArea.value ? adminMenu : farmMenu).map((item) => ({
    ...item,
    badge: item.path === '/alerts' || item.path === '/admin/alerts' ? ui.pendingAlerts : undefined,
  })),
)

const roleLabel = computed(() => (auth.isAdmin ? '平台管理员' : '养殖户'))

/** 后端 displayName 形如「养殖户·张建国」，头像与问候只取姓名部分 */
const personName = computed(() => auth.displayName.split('·').pop() || auth.displayName)

const weatherInfo = computed(() => {
  if (!weather.value) return null
  return { temp: weather.value.temperature, text: weather.value.text, icon: weather.value.icon }
})

const pageTitle = computed(() => (route.meta.title as string) ?? '')
const pageSubtitle = computed(() => (route.meta.sub as string) ?? '')

function switchPond(event: Event) {
  const id = Number((event.target as HTMLSelectElement).value)
  pondStore.select(id)
  realtime.switchPond(id)
}

async function loadWeather() {
  try {
    // 管理端没有塘口时用后端默认城市，养殖端按当前塘口所在城市
    weather.value = await weatherApi.current(activeId.value ?? undefined)
  } catch (error) {
    console.error('天气数据加载失败', error)
    weather.value = null
  }
}

async function handleLogout() {
  await auth.logout()
  realtime.reset()
  router.replace('/login')
}

let alertTimer: number | undefined

onMounted(async () => {
  await Promise.all([pondStore.load(), ui.loadPendingAlerts()])

  if (isFarmArea.value) realtime.start(activeId.value)
  void loadWeather()

  alertTimer = window.setInterval(() => void ui.loadPendingAlerts(), 30000)
})

onBeforeUnmount(() => {
  realtime.stop()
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
    void loadWeather()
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
    <div class="shell-bg" aria-hidden="true" />

    <ReferenceSidebar
      :items="menuItems"
      :active-path="route.path"
      :collapsed="collapsed"
      @item-click="activate($event.path)"
      @toggle-collapse="collapsed = !collapsed"
    />

    <div class="main" :class="{ 'is-collapsed': collapsed }">
      <ReferenceHeader
        :location="isAdminArea ? '全平台视图' : ''"
        :weather="weatherInfo"
        :pending-alerts="ui.pendingAlerts"
        :user-name="personName"
        :user-role="roleLabel"
        :show-status="isFarmArea"
        @refresh="realtime.refresh(activeId)"
        @alerts="router.push(isAdminArea ? '/admin/alerts' : '/alerts')"
        @user="profileOpen = true"
      >
        <template v-if="isFarmArea && ponds.length" #leading>
          <label class="pond-picker">
            <select :value="activeId ?? undefined" @change="switchPond">
              <option v-for="pond in ponds" :key="pond.id" :value="pond.id">
                {{ pond.pondName }}
              </option>
            </select>
          </label>
        </template>
      </ReferenceHeader>

      <div v-if="route.path !== '/overview'" class="page-head">
        <h1>{{ pageTitle }}</h1>
        <p v-if="pageSubtitle">{{ pageSubtitle }}</p>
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

/* 参考图主背景：山水池塘照片铺满工作区，固定不随滚动 */
.shell-bg {
  position: fixed;
  inset: 0;
  z-index: 0;
  background: url('/assets/background/pond-dashboard-background.png') center / cover no-repeat;
}

.main {
  position: relative;
  z-index: 1;
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  padding: 0 24px;
}

.page-head {
  padding: 14px 4px 8px;
}

.page-head h1 {
  margin: 0;
  font-size: 24px;
  font-weight: 700;
  letter-spacing: -0.3px;
  color: var(--ink);
}

.page-head p {
  margin: 4px 0 0;
  font-size: 14px;
  color: var(--ink-2);
}

.content {
  flex: 1;
  min-width: 0;
  padding: 8px 0 24px;
}

/* ---------- 状态栏 ---------- */
.foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-top: 8px;
  padding: 12px 16px;
  border-radius: var(--radius-md);
  border: 1px solid var(--glass-border);
  background: var(--glass);
  backdrop-filter: blur(14px) saturate(125%);
  font-size: 13px;
  color: var(--ink-2);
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
  box-shadow: 0 0 0 3px rgba(23, 167, 122, 0.18);
}

.mono {
  font-family: var(--font-mono);
}

.foot-btn {
  padding: 5px 12px;
  border-radius: 8px;
  border: 1px solid var(--glass-border);
  background: var(--glass);
  color: var(--ink-2);
  font-family: inherit;
  font-size: 13px;
  cursor: pointer;
  transition: all var(--transition-fast);
}

.foot-btn:hover {
  background: var(--glass-strong);
  border-color: var(--primary);
  color: var(--primary-strong);
}

@media (max-width: 960px) {
  .shell {
    flex-direction: column;
  }

  .main {
    padding: 0 16px;
  }

  .foot {
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }
}
</style>

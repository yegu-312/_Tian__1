<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ApiError } from '@/api/client'
import AgentFab from '@/components/base/AgentFab.vue'
import NoPondState from '@/components/base/NoPondState.vue'
import { AUTH_STORAGE_KEY } from '@/stores/auth'
import { usePondStore } from '@/stores/pond'
import { useRealtimeStore } from '@/stores/realtime'

const route = useRoute()
const ponds = usePondStore()
const realtime = useRealtimeStore()
const ready = ref(false)
const loadError = ref('')
const pond = computed(() => ready.value ? ponds.resolveActivePond(route.query.pondId) : null)

async function loadPonds() {
  loadError.value = ''
  try {
    await ponds.load()
    ready.value = true
  } catch (error) {
    loadError.value = error instanceof ApiError ? error.message : '鱼塘列表加载失败'
  }
}

function syncPolling() {
  if (!pond.value || document.hidden) {
    realtime.stop()
    return
  }
  realtime.start(pond.value.id, 240)
}

watch(() => pond.value?.id, (id) => {
  realtime.reset()
  if (!id) return
  ponds.select(id)
  syncPolling()
})

/** 另一窗口登出或切换账号时丢弃此前快照，重新走路由守卫与后端会话校验。 */
function onStorage(event: StorageEvent) {
  if (event.key === AUTH_STORAGE_KEY || event.key === null) window.location.reload()
}

onMounted(() => {
  window.addEventListener('storage', onStorage)
  document.addEventListener('visibilitychange', syncPolling)
  void loadPonds()
})

onBeforeUnmount(() => {
  window.removeEventListener('storage', onStorage)
  document.removeEventListener('visibilitychange', syncPolling)
  realtime.reset()
})
</script>

<template>
  <template v-if="pond"><router-view /><AgentFab /></template>
  <main v-else class="twin-gate">
    <section v-if="loadError" class="card" role="alert">
      <p>{{ loadError }}</p>
      <button type="button" class="btn btn-primary" @click="loadPonds">重新加载</button>
    </section>
    <p v-else-if="!ready" class="connecting" role="status">正在连接鱼塘…</p>
    <NoPondState v-else-if="!ponds.hasPonds" />
    <section v-else class="card">
      <h2>当前鱼塘不可用</h2>
      <p>只能查看当前账号下的在养鱼塘。</p>
      <router-link v-if="ponds.hasActivePonds" class="btn btn-primary" :to="{ name: 'twin' }" replace>
        查看可用鱼塘
      </router-link>
      <router-link v-else class="btn btn-primary" to="/ponds">查看鱼塘管理</router-link>
    </section>
  </main>
</template>

<style scoped>
.twin-gate {
  min-height: 100dvh;
  display: grid;
  place-items: center;
  padding: 20px;
  background: linear-gradient(#0b2737aa, #0b2737dd), url('/assets/background/pond-dashboard-background.png') center / cover;
}

.connecting {
  color: white;
}

section {
  display: grid;
  gap: 12px;
  justify-items: center;
  padding: 40px;
}
</style>

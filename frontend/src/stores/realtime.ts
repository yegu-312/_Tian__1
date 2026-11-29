import { ref } from 'vue'
import { defineStore } from 'pinia'
import { monitorApi } from '@/api/farm'
import { ApiError } from '@/api/client'
import type { Realtime } from '@/api/types'

const POLL_INTERVAL = 3000

export const useRealtimeStore = defineStore('realtime', () => {
  const data = ref<Realtime | null>(null)
  const loading = ref(false)
  const online = ref(false)
  const error = ref<string | null>(null)
  const updatedAt = ref<number>(0)
  const running = ref(false)

  let timer: number | null = null
  let inFlight = false
  let currentPondId: number | null = null

  async function refresh(pondId?: number | null) {
    if (inFlight) return
    inFlight = true
    loading.value = true
    try {
      const result = await monitorApi.realtime({ pondId: pondId ?? undefined, historyLimit: 180 })
      data.value = result
      online.value = true
      error.value = null
      updatedAt.value = Date.now()
    } catch (e) {
      online.value = false
      error.value = e instanceof ApiError ? e.message : '实时数据获取失败'
    } finally {
      loading.value = false
      inFlight = false
    }
  }

  function stop() {
    if (timer !== null) {
      window.clearInterval(timer)
      timer = null
    }
    running.value = false
  }

  function start(pondId?: number | null) {
    currentPondId = pondId ?? null
    stop()
    running.value = true
    void refresh(currentPondId)
    timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return
      void refresh(currentPondId)
    }, POLL_INTERVAL)
  }

  /** 切换鱼塘：清空旧数据，避免图表闪一下别的塘 */
  function switchPond(pondId: number | null) {
    if (currentPondId === pondId) return
    data.value = null
    start(pondId)
  }

  function reset() {
    stop()
    data.value = null
    error.value = null
    updatedAt.value = 0
    currentPondId = null
  }

  return {
    data,
    loading,
    online,
    error,
    updatedAt,
    running,
    refresh,
    start,
    stop,
    switchPond,
    reset,
  }
})

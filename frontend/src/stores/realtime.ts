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
  // 停止轮询或切塘后，旧请求的成功、错误和 finally 都不应覆盖新订阅。
  let generation = 0
  let currentPondId: number | null = null
  let predictMinutes: number | undefined

  async function refresh(pondId?: number | null) {
    if (loading.value) return
    const request = generation
    loading.value = true
    try {
      const result = await monitorApi.realtime({ pondId: pondId ?? undefined, historyLimit: 180, predictMinutes })
      if (request !== generation) return
      data.value = result
      online.value = true
      error.value = null
      updatedAt.value = Date.now()
    } catch (e) {
      if (request !== generation) return
      if (e instanceof ApiError && e.code === 403) clearSnapshot()
      online.value = false
      error.value = e instanceof ApiError ? e.message : '实时数据获取失败'
    } finally {
      if (request === generation) loading.value = false
    }
  }

  function stop() {
    generation++
    loading.value = false
    predictMinutes = undefined
    if (timer !== null) {
      window.clearInterval(timer)
      timer = null
    }
    running.value = false
  }

  function start(pondId?: number | null, horizon?: number) {
    const id = pondId ?? null
    if (running.value && currentPondId === id && predictMinutes === horizon) return
    stop()
    if (currentPondId !== id) clearSnapshot()
    currentPondId = id
    predictMinutes = horizon
    running.value = true
    void refresh(currentPondId)
    timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return
      void refresh(currentPondId)
    }, POLL_INTERVAL)
  }

  /** 切换鱼塘沿用当前订阅的预测时长。 */
  function switchPond(pondId: number | null) {
    start(pondId, predictMinutes)
  }

  function clearSnapshot() {
    data.value = null
    online.value = false
    error.value = null
    updatedAt.value = 0
  }

  function reset() {
    stop()
    clearSnapshot()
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

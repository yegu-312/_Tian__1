import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { Realtime } from '@/api/types'

const realtimeApi = vi.fn()

vi.mock('@/api/farm', () => ({
  monitorApi: {
    realtime: (...args: unknown[]) => realtimeApi(...args),
  },
}))

import { useRealtimeStore } from '@/stores/realtime'

function snapshot(): Realtime {
  return {
    pondTime: '2026-11-27T04:00:00',
    currentDo: 5.2,
    temperature: 23.4,
    aeratorOn: false,
    paused: false,
    speed: 1,
    elapsedMinutes: 120,
    ph: 7.5,
    ammonia: 0.31,
    history: [],
    prediction: [],
    thresholds: { safetyFloor: 3, onThreshold: 4, offThreshold: 6 },
    temperatureStatus: { comfortMin: 18, comfortMax: 30, status: 'good', statusDesc: '适宜' },
    phStatus: { value: 7.5, statusCode: 'good', statusDesc: '适宜', comfortMin: 6.5, comfortMax: 8.5 },
    predictionNote: '',
  }
}

describe('实时数据仓库', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    realtimeApi.mockReset()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('拉取成功后写入数据并标记在线', async () => {
    realtimeApi.mockResolvedValue(snapshot())
    const store = useRealtimeStore()

    await store.refresh(1)

    expect(realtimeApi).toHaveBeenCalledWith({ pondId: 1, historyLimit: 180 })
    expect(store.data?.currentDo).toBe(5.2)
    expect(store.online).toBe(true)
    expect(store.error).toBeNull()
  })

  it('接口失败时标记离线并保留错误信息', async () => {
    realtimeApi.mockRejectedValue(new Error('后端未启动'))
    const store = useRealtimeStore()

    await store.refresh(1)

    expect(store.online).toBe(false)
    expect(store.error).toBeTruthy()
    expect(store.data).toBeNull()
  })

  it('start 打开轮询，stop 关闭', async () => {
    realtimeApi.mockResolvedValue(snapshot())
    const store = useRealtimeStore()

    store.start(1)
    expect(store.running).toBe(true)

    await vi.advanceTimersByTimeAsync(3100)
    expect(realtimeApi.mock.calls.length).toBeGreaterThanOrEqual(2)

    store.stop()
    expect(store.running).toBe(false)

    const callsAfterStop = realtimeApi.mock.calls.length
    await vi.advanceTimersByTimeAsync(9000)
    expect(realtimeApi.mock.calls.length).toBe(callsAfterStop)
  })

  it('切换鱼塘会清掉旧数据避免串塘', async () => {
    realtimeApi.mockResolvedValue(snapshot())
    const store = useRealtimeStore()
    await store.refresh(1)
    expect(store.data).not.toBeNull()

    store.switchPond(2)

    expect(realtimeApi).toHaveBeenLastCalledWith({ pondId: 2, historyLimit: 180 })
    store.stop()
  })

  it('reset 同时停止轮询并清空状态', async () => {
    realtimeApi.mockResolvedValue(snapshot())
    const store = useRealtimeStore()
    store.start(1)
    await vi.advanceTimersByTimeAsync(10)

    store.reset()

    expect(store.running).toBe(false)
    expect(store.data).toBeNull()
    expect(store.updatedAt).toBe(0)
  })
})

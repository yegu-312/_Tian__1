import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { Realtime } from '@/api/types'
import { ApiError } from '@/api/client'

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
    store.start(1)
    expect(realtimeApi).toHaveBeenCalledTimes(1)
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

  it('切塘后旧请求晚到不能覆盖当前塘的数据', async () => {
    let resolveOld!: (value: Realtime) => void
    realtimeApi.mockReturnValueOnce(new Promise<Realtime>((resolve) => { resolveOld = resolve }))
    realtimeApi.mockResolvedValueOnce({ ...snapshot(), currentDo: 8.4 })
    const store = useRealtimeStore()
    store.start(1, 240)
    store.switchPond(2)
    expect(realtimeApi).toHaveBeenLastCalledWith({ pondId: 2, historyLimit: 180, predictMinutes: 240 })
    await vi.advanceTimersByTimeAsync(0)
    expect(store.data?.currentDo).toBe(8.4)

    resolveOld(snapshot())
    await vi.advanceTimersByTimeAsync(0)
    expect(store.data?.currentDo).toBe(8.4)
    store.stop()
  })

  it('暂停时废弃在途结果，恢复时立即请求四小时预测', async () => {
    realtimeApi.mockResolvedValue(snapshot())
    const store = useRealtimeStore()
    store.start(1, 240)
    store.stop()
    await vi.advanceTimersByTimeAsync(9000)
    expect(store.data).toBeNull()
    expect(realtimeApi).toHaveBeenCalledTimes(1)

    store.start(1, 240)
    expect(realtimeApi).toHaveBeenCalledTimes(2)
    expect(realtimeApi).toHaveBeenLastCalledWith({ pondId: 1, historyLimit: 180, predictMinutes: 240 })
    store.stop()
  })

  it('短暂断网保留最近快照，访问权限失效清空快照', async () => {
    realtimeApi.mockResolvedValueOnce(snapshot())
      .mockRejectedValueOnce(new ApiError('连接失败'))
      .mockRejectedValueOnce(new ApiError('无权限', 403))
    const store = useRealtimeStore()
    await store.refresh(1)
    await store.refresh(1)
    expect(store.online).toBe(false)
    expect(store.data?.currentDo).toBe(5.2)

    await store.refresh(1)
    expect(store.data).toBeNull()
    expect(store.updatedAt).toBe(0)
  })
})

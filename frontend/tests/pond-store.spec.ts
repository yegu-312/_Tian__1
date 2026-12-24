import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { Pond } from '@/api/types'

const list = vi.fn()
const create = vi.fn()
const remove = vi.fn()

vi.mock('@/api/farm', () => ({
  pondApi: {
    list: (...args: unknown[]) => list(...args),
    create: (...args: unknown[]) => create(...args),
    remove: (...args: unknown[]) => remove(...args),
  },
}))

import { usePondStore } from '@/stores/pond'

function pond(id: number, name: string): Pond {
  return {
    id,
    pondName: name,
    pondTime: '2026-11-27T04:00:00',
    currentDo: 5,
    temperature: 23,
    ph: 7.5,
    aeratorOn: false,
    paused: false,
    speed: 1,
    addressRegion: null,
    addressDetail: null,
    areaMu: null,
    avgDepth: null,
    cultureMode: null,
    species: null,
    fryCount: null,
    stockingDate: null,
    status: '在养',
    ownerId: 1,
    lifecycle: 'active',
    lifecycleDesc: '在养',
  }
}

describe('鱼塘仓库', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    list.mockReset()
    create.mockReset()
    remove.mockReset()
  })

  it('首次加载自动选中第一口塘', async () => {
    list.mockResolvedValue([pond(2, '二号塘'), pond(3, '三号塘')])
    const store = usePondStore()

    await store.load()

    expect(store.ponds).toHaveLength(2)
    expect(store.activeId).toBe(2)
    expect(store.activePond?.pondName).toBe('二号塘')
    expect(localStorage.getItem('aquaguard.activePond')).toBe('2')
  })

  it('刷新后保留仍然存在的选中项', async () => {
    localStorage.setItem('aquaguard.activePond', '3')
    list.mockResolvedValue([pond(2, '二号塘'), pond(3, '三号塘')])
    const store = usePondStore()

    await store.load()

    expect(store.activeId).toBe(3)
  })

  it('选中项被删除后回落到第一口塘', async () => {
    localStorage.setItem('aquaguard.activePond', '99')
    list.mockResolvedValue([pond(2, '二号塘')])
    const store = usePondStore()

    await store.load()

    expect(store.activeId).toBe(2)
  })

  it('切换当前塘会清掉指向同一口塘的对比', async () => {
    list.mockResolvedValue([pond(1, '一号塘'), pond(2, '二号塘')])
    const store = usePondStore()
    await store.load()
    store.select(1)
    store.selectCompare(2)

    store.select(2)

    expect(store.compareId).toBeNull()
  })

  it('删除后重新拉取列表', async () => {
    list.mockResolvedValueOnce([pond(1, '一号塘')]).mockResolvedValueOnce([])
    remove.mockResolvedValue(undefined)
    const store = usePondStore()
    await store.load()

    await store.remove(1)

    expect(remove).toHaveBeenCalledWith(1)
    expect(store.ponds).toHaveLength(0)
    expect(store.activeId).toBeNull()
  })

  it('新建后自动切到新塘', async () => {
    list.mockResolvedValueOnce([pond(1, '一号塘')]).mockResolvedValueOnce([pond(1, '一号塘'), pond(4, '四号塘')])
    create.mockResolvedValue(pond(4, '四号塘'))
    const store = usePondStore()
    await store.load()

    await store.create('四号塘')

    expect(create).toHaveBeenCalledWith('四号塘')
    expect(store.activeId).toBe(4)
  })

  it('对比对象不存在时会被清理', async () => {
    list.mockResolvedValue([pond(1, '一号塘')])
    const store = usePondStore()
    await store.load()
    store.selectCompare(8)

    list.mockResolvedValue([pond(1, '一号塘')])
    await store.load()

    expect(store.compareId).toBeNull()
  })

  it('孪生链接只能选中本人在养塘，显式指定无效塘口时不替换为其他塘口', async () => {
    list.mockResolvedValue([pond(1, '一号塘'), { ...pond(2, '二号塘'), lifecycle: 'closed' }, pond(3, '三号塘')])
    const store = usePondStore()
    await store.load()
    store.select(2)

    expect(store.resolveActivePond(undefined)?.id).toBe(1)
    expect(store.resolveActivePond('3')?.id).toBe(3)
    expect(store.resolveActivePond('2')).toBeNull()
    expect(store.resolveActivePond('99')).toBeNull()
    expect(store.resolveActivePond(['1', '3'])).toBeNull()
  })
})

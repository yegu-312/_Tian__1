import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { pondApi } from '@/api/farm'
import type { Pond } from '@/api/types'

const ACTIVE_KEY = 'aquaguard.activePond'

function readStored(key: string): number | null {
  try {
    const raw = localStorage.getItem(key)
    const value = raw ? Number(raw) : NaN
    return Number.isFinite(value) && value > 0 ? value : null
  } catch {
    return null
  }
}

export const usePondStore = defineStore('pond', () => {
  const ponds = ref<Pond[]>([])
  const activeId = ref<number | null>(readStored(ACTIVE_KEY))
  const compareId = ref<number | null>(null)
  const loading = ref(false)

  const activePond = computed(() => ponds.value.find((p) => p.id === activeId.value) ?? null)
  const comparePond = computed(() => ponds.value.find((p) => p.id === compareId.value) ?? null)
  const activeName = computed(() => activePond.value?.pondName ?? '未选择鱼塘')
  const hasPonds = computed(() => ponds.value.length > 0)
  /** 在养中的塘口（lifecycle === 'active'）；待审/弃置的不算 */
  const activePonds = computed(() => ponds.value.filter((p) => p.lifecycle === 'active'))
  const hasActivePonds = computed(() => activePonds.value.length > 0)

  /** 显式链接必须精确匹配当前账号的在养塘。仅无参数直达时按上次选择、首口在养塘回落。 */
  function resolveActivePond(queryId: unknown): Pond | null {
    if (queryId !== undefined) {
      return activePonds.value.find((pond) => String(pond.id) === queryId) ?? null
    }
    return activePond.value?.lifecycle === 'active' ? activePond.value : activePonds.value[0] ?? null
  }

  function persistActive(id: number | null) {
    activeId.value = id
    try {
      if (id) localStorage.setItem(ACTIVE_KEY, String(id))
      else localStorage.removeItem(ACTIVE_KEY)
    } catch {
      /* ignore */
    }
  }

  function select(id: number) {
    if (id === activeId.value) return
    persistActive(id)
    if (compareId.value === id) compareId.value = null
  }

  function selectCompare(id: number | null) {
    compareId.value = id
  }

  /** 拉取鱼塘列表；若当前选中项已失效则回落到第一个 */
  async function load() {
    loading.value = true
    try {
      const list = await pondApi.list()
      ponds.value = list
      const exists = list.some((p) => p.id === activeId.value)
      if (!exists) persistActive(list[0]?.id ?? null)
      if (compareId.value && !list.some((p) => p.id === compareId.value)) compareId.value = null
      return list
    } finally {
      loading.value = false
    }
  }

  async function create(pondName: string) {
    const created = await pondApi.create(pondName)
    await load()
    if (created?.id) select(created.id)
    return created
  }

  async function remove(id: number) {
    await pondApi.remove(id)
    await load()
  }

  function patch(pond: Pond) {
    const index = ponds.value.findIndex((p) => p.id === pond.id)
    if (index >= 0) ponds.value[index] = { ...ponds.value[index], ...pond }
  }

  return {
    ponds,
    activeId,
    compareId,
    loading,
    activePond,
    comparePond,
    activeName,
    hasPonds,
    activePonds,
    hasActivePonds,
    resolveActivePond,
    load,
    select,
    selectCompare,
    create,
    remove,
    patch,
    persistActive,
  }
})

import { ref } from 'vue'
import { defineStore } from 'pinia'
import type { Notice } from '@/api/types'
import { alertApi, noticeApi } from '@/api/farm'

export type ToastTone = 'default' | 'success' | 'warning' | 'danger'

export interface Toast {
  id: number
  message: string
  tone: ToastTone
}

let seq = 0

export const useUiStore = defineStore('ui', () => {
  const toasts = ref<Toast[]>([])
  const notices = ref<Notice[]>([])
  const sidebarOpen = ref(false)
  /** 未确认告警数：>0 时侧栏「告警中心」整行变红 */
  const pendingAlerts = ref(0)

  function dismiss(id: number) {
    toasts.value = toasts.value.filter((t) => t.id !== id)
  }

  function toast(message: string, tone: ToastTone = 'default', duration = 3200) {
    const id = ++seq
    toasts.value = [...toasts.value, { id, message, tone }]
    if (duration > 0) window.setTimeout(() => dismiss(id), duration)
    return id
  }

  function success(message: string) {
    return toast(message, 'success')
  }

  function warn(message: string) {
    return toast(message, 'warning')
  }

  function error(message: string) {
    return toast(message, 'danger', 4200)
  }

  /** 拉未确认告警数量，供侧栏红色提示用 */
  async function loadPendingAlerts() {
    try {
      const page = await alertApi.list({ status: 'pending', page: 1, size: 1 })
      pendingAlerts.value = page.total ?? 0
    } catch {
      /* 拿不到就不提示，不打断主流程 */
    }
  }

  async function loadNotices() {
    try {
      notices.value = await noticeApi.active()
    } catch {
      notices.value = []
    }
  }

  function toggleSidebar(value?: boolean) {
    sidebarOpen.value = value ?? !sidebarOpen.value
  }

  return {
    toasts,
    notices,
    sidebarOpen,
    pendingAlerts,
    toast,
    success,
    warn,
    error,
    dismiss,
    loadNotices,
    loadPendingAlerts,
    toggleSidebar,
  }
})

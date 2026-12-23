import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { authApi } from '@/api/auth'
import type { Portal } from '@/api/auth'
import type { LoginUser, RegisterPayload } from '@/api/types'

export const AUTH_STORAGE_KEY = 'aquaguard.user'

function readCached(): LoginUser | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY)
    return raw ? (JSON.parse(raw) as LoginUser) : null
  } catch {
    return null
  }
}

export const useAuthStore = defineStore('auth', () => {
  const user = ref<LoginUser | null>(readCached())
  const loading = ref(false)
  /** 是否已经向后端确认过会话，避免刷新页面时守卫误判 */
  const verified = ref(false)

  const isAuthenticated = computed(() => user.value !== null)
  const isAdmin = computed(() => user.value?.role === 'admin')
  const displayName = computed(() => user.value?.displayName || user.value?.username || '')

  function persist(value: LoginUser | null) {
    user.value = value
    try {
      if (value) localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(value))
      else localStorage.removeItem(AUTH_STORAGE_KEY)
    } catch {
      /* 隐私模式忽略 */
    }
  }

  /**
   * 登录：portal 为 'admin' / 'user' 时后端会校验角色与入口是否匹配；
   * 传空串则不校验（统一入口，角色完全按账号判定）。
   */
  async function login(username: string, password: string, portal: Portal = '') {
    loading.value = true
    try {
      const result = await authApi.login(username, password, portal)
      persist(result)
      verified.value = true
      return result
    } finally {
      loading.value = false
    }
  }

  /** 注册即登录：后端注册成功后直接建立会话 */
  async function register(payload: RegisterPayload) {
    loading.value = true
    try {
      const result = await authApi.register(payload)
      persist(result)
      verified.value = true
      return result
    } finally {
      loading.value = false
    }
  }

  /** 用后端会话校正本地缓存，失败即视为未登录 */
  async function fetchMe() {
    try {
      const result = await authApi.me()
      persist(result)
      return result
    } catch {
      persist(null)
      return null
    } finally {
      verified.value = true
    }
  }

  async function logout() {
    try {
      await authApi.logout()
    } catch {
      /* 会话已失效也应清空本地 */
    }
    persist(null)
    verified.value = true
  }

  /** 401 时由拦截器触发，不调用接口 */
  function clear() {
    persist(null)
    verified.value = true
  }

  return {
    user,
    loading,
    verified,
    isAuthenticated,
    isAdmin,
    displayName,
    login,
    register,
    logout,
    fetchMe,
    clear,
  }
})

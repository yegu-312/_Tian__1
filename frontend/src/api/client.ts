import axios, { AxiosError, type AxiosRequestConfig, type AxiosInstance } from 'axios'
import type { ApiResult } from './types'

/** 业务异常：code 为后端业务码，0 表示网络/超时等本地错误 */
export class ApiError extends Error {
  readonly code: number

  constructor(message: string, code = 0) {
    super(message)
    this.name = 'ApiError'
    this.code = code
  }
}

const OPERATOR_KEY = 'aquaguard.operator'

/** HTTP 头只能安全承载 ASCII，操作人限制为字母数字与 _ . - */
export function normalizeOperator(raw: unknown): string {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[^A-Za-z0-9_.-]/g, '')
    .slice(0, 24)
  return cleaned || 'admin'
}

export function getOperator(): string {
  try {
    return normalizeOperator(localStorage.getItem(OPERATOR_KEY))
  } catch {
    return 'admin'
  }
}

export function setOperator(value: string): string {
  const normalized = normalizeOperator(value)
  try {
    localStorage.setItem(OPERATOR_KEY, normalized)
  } catch {
    /* 隐私模式忽略 */
  }
  return normalized
}

/** 401 统一出口，由 auth store 注册，避免 api 层反向依赖 store */
let unauthorizedHandler: (() => void) | null = null

export function onUnauthorized(handler: () => void): void {
  unauthorizedHandler = handler
}

const instance: AxiosInstance = axios.create({
  baseURL: '/api',
  timeout: 15000,
  withCredentials: true,
  headers: { Accept: 'application/json' },
})

instance.interceptors.request.use((config) => {
  const method = (config.method ?? 'get').toUpperCase()
  if (method !== 'GET' && !config.url?.startsWith('/auth/')) {
    config.headers.set('X-Operator', getOperator())
  }
  return config
})

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error

  const axiosError = error as AxiosError<ApiResult<unknown>>
  if (axiosError?.isAxiosError) {
    const payload = axiosError.response?.data
    const status = axiosError.response?.status ?? 0
    if (axiosError.code === 'ECONNABORTED') {
      return new ApiError('请求超时，后端没有在 15 秒内响应', 0)
    }
    if (!axiosError.response) {
      return new ApiError('无法连接后端服务，请确认服务已启动', 0)
    }
    return new ApiError(payload?.message || `请求失败（HTTP ${status}）`, payload?.code ?? status)
  }
  return new ApiError((error as Error)?.message || '未知错误', 0)
}

instance.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiResult<unknown>>) => {
    if (error.response?.status === 401 || error.response?.data?.code === 401) {
      unauthorizedHandler?.()
    }
    return Promise.reject(toApiError(error))
  },
)

/** 解包 { code, message, data }，非 200 抛 ApiError */
async function unwrap<T>(promise: Promise<{ data: ApiResult<T> }>): Promise<T> {
  const response = await promise
  const payload = response.data
  if (!payload || typeof payload.code !== 'number') {
    throw new ApiError('响应格式不正确，缺少 code 字段', 0)
  }
  if (payload.code !== 200) {
    if (payload.code === 401) unauthorizedHandler?.()
    throw new ApiError(payload.message || '请求失败', payload.code)
  }
  return payload.data
}

export const http = {
  get: <T>(url: string, config?: AxiosRequestConfig) => unwrap<T>(instance.get(url, config)),
  post: <T>(url: string, body?: unknown, config?: AxiosRequestConfig) =>
    unwrap<T>(instance.post(url, body, config)),
  put: <T>(url: string, body?: unknown, config?: AxiosRequestConfig) =>
    unwrap<T>(instance.put(url, body, config)),
  del: <T>(url: string, config?: AxiosRequestConfig) => unwrap<T>(instance.delete(url, config)),
  /** 二进制下载（CSV 导出等），失败时尝试解析后端 JSON 错误信息 */
  async blob(url: string, config?: AxiosRequestConfig): Promise<Blob> {
    try {
      const response = await instance.get(url, { ...config, responseType: 'blob' })
      return response.data as Blob
    } catch (error) {
      const axiosError = error as AxiosError
      const data = axiosError.response?.data
      if (data instanceof Blob) {
        try {
          const text = await data.text()
          const payload = JSON.parse(text) as ApiResult<unknown>
          if (payload?.message) throw new ApiError(payload.message, payload.code ?? 0)
        } catch (inner) {
          if (inner instanceof ApiError) throw inner
        }
      }
      throw toApiError(error)
    }
  },
}

export default instance

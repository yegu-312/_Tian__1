import { http } from './client'
import type { AgentStatus } from './types'

export const agentApi = {
  status: () => http.get<AgentStatus>('/agent/status'),
  history: (limit = 20) => http.get<unknown[]>('/agent/history', { params: { limit } }),
  reset: () => http.post<void>('/agent/reset'),
  reject: (actionId: string) => http.post<void>('/agent/reject', { actionId }),
}

export * from './types'
export { ApiError, getOperator, normalizeOperator, setOperator, onUnauthorized } from './client'
export { authApi, systemApi } from './auth'
export { adminApi } from './admin'

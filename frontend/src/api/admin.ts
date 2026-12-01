import { http } from './client'
import type {
  AdminPond,
  AdminSettings,
  AdminStats,
  AdminUser,
  Alert,
  Notice,
  OperationLog,
  PageResult,
  PondApply,
} from './types'

export const adminApi = {
  stats: () => http.get<AdminStats>('/admin/stats'),

  users: (params: {
    page?: number
    size?: number
    keyword?: string
    role?: string
    enabled?: number
    city?: string
    county?: string
  } = {}) => http.get<PageResult<AdminUser>>('/admin/users', { params }),
  user: (id: number) => http.get<AdminUser>(`/admin/users/${id}`),
  toggleUser: (id: number) => http.post<AdminUser>(`/admin/users/${id}/toggle`),
  demoGenerate: (prefix: string, count: number) =>
    http.post<Array<{ username: string; displayName: string; phone: string }>>('/admin/users/demo-generate', { prefix, count }),
  demoClean: () => http.del<number>('/admin/users/demo'),

  ponds: (params: {
    page?: number
    size?: number
    keyword?: string
    city?: string
    county?: string
    lifecycle?: string
    status?: string
  } = {}) => http.get<PageResult<AdminPond>>('/admin/ponds', { params }),
  pond: (id: number) => http.get<Record<string, unknown>>(`/admin/ponds/${id}`),

  settings: () => http.get<AdminSettings>('/admin/settings'),
  updateSettings: (payload: AdminSettings) => http.put<AdminSettings>('/admin/settings', payload),

  notices: () => http.get<Notice[]>('/admin/notices'),
  createNotice: (payload: { title: string; content: string; level: 'info' | 'warn' }) =>
    http.post<Notice>('/admin/notices', payload),
  updateNotice: (id: number, payload: { title: string; content: string; level: 'info' | 'warn' }) =>
    http.put<Notice>(`/admin/notices/${id}`, payload),
  toggleNotice: (id: number) => http.post<Notice>(`/admin/notices/${id}/toggle`),
  deleteNotice: (id: number) => http.del<void>(`/admin/notices/${id}`),

  alerts: (params: {
    level?: string
    status?: string
    keyword?: string
    city?: string
    county?: string
    page?: number
    size?: number
  } = {}) => http.get<PageResult<Alert>>('/admin/alerts', { params }),
  ackAlert: (id: number) => http.post<void>(`/admin/alerts/${id}/ack`),

  logs: (params: {
    page?: number
    size?: number
    keyword?: string
    module?: string
    action?: string
    operator?: string
  } = {}) => http.get<PageResult<OperationLog>>('/admin/logs', { params }),

  applies: (params: {
    page?: number
    size?: number
    status?: string
    applyType?: string
    keyword?: string
    city?: string
    county?: string
  } = {}) => http.get<PageResult<PondApply>>('/pond-applies/page', { params }),
  pendingCount: () => http.get<{ count: number }>('/pond-applies/pending-count'),
  approve: (id: number) => http.post<void>(`/pond-applies/${id}/approve`),
  reject: (id: number, note?: string) =>
    http.post<void>(`/pond-applies/${id}/reject`, { note }),
}

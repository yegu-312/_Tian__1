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

  users: () => http.get<AdminUser[]>('/admin/users'),
  user: (id: number) => http.get<AdminUser>(`/admin/users/${id}`),
  toggleUser: (id: number) => http.post<AdminUser>(`/admin/users/${id}/toggle`),

  ponds: () => http.get<AdminPond[]>('/admin/ponds'),
  pond: (id: number) => http.get<Record<string, unknown>>(`/admin/ponds/${id}`),

  settings: () => http.get<AdminSettings>('/admin/settings'),
  updateSettings: (payload: AdminSettings) => http.put<AdminSettings>('/admin/settings', payload),

  notices: () => http.get<Notice[]>('/admin/notices'),
  createNotice: (payload: { title: string; content: string; level: 'info' | 'warn' }) =>
    http.post<Notice>('/admin/notices', payload),
  toggleNotice: (id: number) => http.post<Notice>(`/admin/notices/${id}/toggle`),

  alerts: (params: { level?: string; status?: string; page?: number; size?: number } = {}) =>
    http.get<PageResult<Alert>>('/admin/alerts', { params }),
  ackAlert: (id: number) => http.post<void>(`/admin/alerts/${id}/ack`),

  logs: (params: { page?: number; size?: number } = {}) =>
    http.get<PageResult<OperationLog>>('/admin/logs', { params }),

  applies: (params: { page?: number; size?: number; status?: string } = {}) =>
    http.get<PageResult<PondApply>>('/pond-applies/page', { params }),
  pendingCount: () => http.get<{ count: number }>('/pond-applies/pending-count'),
  approve: (id: number) => http.post<void>(`/pond-applies/${id}/approve`),
  reject: (id: number, note?: string) =>
    http.post<void>(`/pond-applies/${id}/reject`, { note }),
}

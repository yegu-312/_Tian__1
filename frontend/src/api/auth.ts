import { http } from './client'
import type { AccountUpdatePayload, LoginUser, RegisterPayload } from './types'

export type Portal = 'admin' | 'user' | ''

export const authApi = {
  login: (username: string, password: string, portal: Portal = '') =>
    http.post<LoginUser>('/auth/login', { username, password, portal }),

  register: (payload: RegisterPayload) => http.post<LoginUser>('/auth/register', payload),

  me: () => http.get<LoginUser>('/auth/me'),

  updateAccount: (payload: AccountUpdatePayload) => http.put<void>('/auth/account', payload),

  deleteAccount: (currentPassword: string) =>
    http.del<void>('/auth/account', { data: { currentPassword } }),

  logout: () => http.post<void>('/auth/logout'),
}

export const systemApi = {
  ping: () => http.get<string>('/ping'),
  dbCheck: () => http.get<string>('/db-check'),
}

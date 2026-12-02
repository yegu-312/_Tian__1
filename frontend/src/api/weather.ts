import { http } from './client'
import type { Weather } from './types'

/** 顶栏天气卡片：后端有缓存，前端不用自己节流 */
export const weatherApi = {
  /** 传 pondId 时按该塘口所在城市取天气 */
  current: (pondId?: number | null) =>
    http.get<Weather>('/weather', { params: pondId ? { pondId } : {} }),
}

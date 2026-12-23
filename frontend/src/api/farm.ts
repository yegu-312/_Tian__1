import { http } from './client'
import type {
  WaterActionVO,
  AeratorLog,
  AeratorStrategy,
  AeratorStrategyPayload,
  Alert,
  Electricity,
  ElectricityCost,
  HistorySeries,
  Notice,
  OperationLog,
  PageResult,
  Pond,
  PondApply,
  PondApplyPayload,
  PondConfig,
  PondConfigPayload,
  PondRealtime,
  PricePeriod,
  Realtime,
  RealtimeQuery,
  PredictionReport,
  SettingPayload,
  SimSetting,
  SmartSchedule,
} from './types'

export const pondApi = {
  list: () => http.get<Pond[]>('/ponds'),
  create: (pondName: string) => http.post<Pond>('/ponds', { pondName }),
  remove: (pondId: number) => http.del<void>(`/ponds/${pondId}`),
  config: (pondId: number) => http.get<PondConfig>('/pond/config', { params: { pondId } }),
  updateConfig: (payload: PondConfigPayload, pondId: number) =>
    http.put<PondConfig>('/pond/config', payload, { params: { pondId } }),
}

export const monitorApi = {
  realtime: (query: RealtimeQuery = {}) =>
    http.get<Realtime>('/monitor/realtime', {
      params: query,
      timeout: 8000,
    }),
  compare: (pondIds: number[], query: RealtimeQuery = {}) =>
    http.get<PondRealtime[]>('/monitor/compare', {
      params: { ...query, pondIds: pondIds.join(',') },
    }),
  history: (query: { pondId?: number; limit?: number } = {}) =>
    http.get<Realtime['history']>('/monitor/history', { params: query }),
  buffer: (pondId?: number) =>
    http.get<Realtime['history']>('/monitor/buffer', { params: { pondId } }),
}

export const historyApi = {
  series: (pondId: number, from: string, to: string) =>
    http.get<HistorySeries>('/history/series', { params: { pondId, from, to } }),
  exportCsv: (pondId: number, from: string, to: string) =>
    http.blob('/history/export', { params: { pondId, from, to } }),
}

export const clockApi = {
  pause: (pondId?: number) => http.post<void>('/clock/pause', undefined, { params: { pondId } }),
  resume: (pondId?: number) => http.post<void>('/clock/resume', undefined, { params: { pondId } }),
  speed: (speed: number, pondId?: number) =>
    http.post<void>('/clock/speed', undefined, { params: { speed, pondId } }),
  setTime: (time: string, pondId?: number) =>
    http.post<void>('/clock/time', undefined, { params: { time, pondId } }),
}

export const aeratorApi = {
  strategy: (pondId?: number) =>
    http.get<AeratorStrategy>('/aerator/strategy', { params: { pondId } }),
  updateStrategy: (payload: AeratorStrategyPayload, pondId?: number) =>
    http.put<AeratorStrategy>('/aerator/strategy', payload, { params: { pondId } }),
  manual: (on: boolean, pondId?: number) =>
    http.post<void>('/aerator/manual', undefined, { params: { on, pondId } }),
}

export const electricityApi = {
  get: (pondId?: number) => http.get<Electricity>('/electricity', { params: { pondId } }),
  update: (pondId: number, periods: PricePeriod[]) =>
    http.put<Electricity>('/electricity', { periods }, { params: { pondId } }),
  cost: (pondId?: number) => http.get<ElectricityCost>('/electricity/cost', { params: { pondId } }),
}

export const alertApi = {
  list: (
    params: {
      page?: number
      size?: number
      level?: string
      status?: string
      alertType?: string
      pondId?: number
      alertId?: number
      handled?: boolean
      keyword?: string
      city?: string
      county?: string
    } = {},
  ) => http.get<PageResult<Alert>>('/alert/list', { params }),
  ack: (id: number) => http.put<void>(`/alert/ack/${id}`),
  handle: (id: number, handlingNote: string) => http.post<void>(`/alert/${id}/handle`, { handlingNote }),
}

/** 换水处置：同时稀释溶氧 / pH / 氨氮 */
export const waterApi = {
  /** 只算不改：返回"预计换后"，用于确认前预览 */
  preview: (pondId: number, percent: number) =>
    http.post<WaterActionVO>(`/pond/${pondId}/water-exchange/preview`, { percent }),
  /** 真正执行换水 */
  exchange: (pondId: number, percent: number) =>
    http.post<WaterActionVO>(`/pond/${pondId}/water-exchange`, { percent }),
}

export const logApi = {
  operation: (params: { page?: number; size?: number; module?: string; operator?: string } = {}) =>
    http.get<PageResult<OperationLog>>('/log/operation', { params }),
  aerator: (params: { page?: number; size?: number; pondId?: number } = {}) =>
    http.get<PageResult<AeratorLog>>('/log/aerator', { params }),
}

export const settingApi = {
  get: (pondId?: number) => http.get<SimSetting>('/setting', { params: { pondId } }),
  update: (payload: SettingPayload, pondId?: number) =>
    http.put<SimSetting>('/setting', payload, { params: { pondId } }),
  reset: (pondId?: number) => http.post<void>('/setting/reset', undefined, { params: { pondId } }),
}

export const noticeApi = {
  active: () => http.get<Notice[]>('/notices/active'),
}

export const applyApi = {
  create: (payload: PondApplyPayload) => http.post<PondApply>('/pond-applies', payload),
  dispose: (pondId: number, reason: string) =>
    http.post<void>(`/pond-applies/dispose/${pondId}`, { reason }),
  /** 删除申请：需带身份证号做身份核验（与实名信息比对） */
  applyDelete: (pondId: number, reason: string, idCard: string) =>
    http.post<void>(`/pond-applies/delete/${pondId}`, { reason, idCard }),
  latest: (pondId: number) =>
    http.get<PondApply | null>('/pond-applies/latest', { params: { pondId } }),
  mine: () => http.get<PondApply[]>('/pond-applies/mine'),
}

/** 智能调度：电价感知调度对比与溶氧预测精度回测（只读） */
export const smartApi = {
  schedule: (pondId: number, scenario: SmartSchedule['scenario']) =>
    http.get<SmartSchedule>('/smart/schedule', { params: { pondId, scenario } }),
  accuracy: (pondId: number) => http.get<PredictionReport>('/smart/accuracy', { params: { pondId } }),
}

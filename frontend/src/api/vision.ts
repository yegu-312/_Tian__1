import { http } from './client'
import type { IntrusionResult, VisionStreamStatus } from './types'

export const visionApi = {
  detect: (file: File, pondId?: number) => {
    const form = new FormData()
    form.append('file', file)
    if (pondId != null) form.append('pondId', String(pondId))
    return http.post<IntrusionResult>('/vision/detect', form, { timeout: 30000 })
  },

  startStream: (pondId: number, url: string, waterPercent: number) =>
    http.post<VisionStreamStatus>('/vision/stream/start', null, {
      params: { pondId, url, waterPercent },
    }),

  startStreamFile: (pondId: number, file: File, waterPercent: number) => {
    const form = new FormData()
    form.append('file', file)
    return http.post<VisionStreamStatus>('/vision/stream/start-file', form, {
      params: { pondId, waterPercent },
      timeout: 30000,
    })
  },

  streamStatus: (pondId: number) =>
    http.get<VisionStreamStatus>('/vision/stream/status', { params: { pondId } }),

  stopStream: (pondId: number) =>
    http.post<void>('/vision/stream/stop', null, { params: { pondId } }),
}

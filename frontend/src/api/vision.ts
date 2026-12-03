import { http } from './client'
import type { IntrusionResult } from './types'

export const visionApi = {
  detect: (file: File, pondId?: number) => {
    const form = new FormData()
    form.append('file', file)
    if (pondId != null) form.append('pondId', String(pondId))
    return http.post<IntrusionResult>('/vision/detect', form, { timeout: 30000 })
  },
}

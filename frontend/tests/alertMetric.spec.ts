import { describe, expect, it } from 'vitest'
import { alertMetric } from '@/utils/alertMetric'
import type { Alert } from '@/api/types'

function alert(partial: Partial<Alert>): Alert {
  return {
    id: 1,
    alertType: 'do_on_threshold',
    alertTypeDesc: '溶氧低于开机阈值',
    level: 'warn',
    levelDesc: '警告',
    status: 'pending',
    statusDesc: '待确认',
    message: '',
    doValue: null,
    pondTime: '2026-12-03T12:00:00',
    ...partial,
  } as Alert
}

describe('alertMetric', () => {
  it('shows dissolved oxygen only for oxygen alerts', () => {
    expect(alertMetric(alert({ doValue: 3.99 }))).toEqual({ label: '溶氧', value: '3.99 mg/L' })
  })

  it('parses temperature from non-oxygen alerts', () => {
    const result = alertMetric(alert({
      alertType: 'temperature_high',
      alertTypeDesc: '水温高于适宜上限',
      message: '李家塘水温 31.2℃，高于适宜上限',
    }))
    expect(result.label).toBe('水温')
    expect(result.value).toBe('31.2 ℃')
  })

  it('does not label intrusion as dissolved oxygen', () => {
    const result = alertMetric(alert({
      alertType: 'intrusion',
      alertTypeDesc: '人员闯入',
      message: '画面检测到 2 名非工作人员进入监控区域',
    }))
    expect(result).toEqual({ label: '人员闯入', value: '—' })
  })
})

import { describe, expect, it } from 'vitest'
import type { ScheduleSlot } from '@/api/types'
import { hhmm, priceBands, savingText } from '@/utils/smartCharts'

function slot(time: string, priceType: ScheduleSlot['priceType']): ScheduleSlot {
  return { time, priceType, price: 0, baselineDo: 6, baselineOn: false, smartDo: 6, smartOn: false }
}

describe('hhmm', () => {
  it('取出时分，兼容 T 与空格分隔', () => {
    expect(hhmm('2026-12-16T05:30:00')).toBe('05:30')
    expect(hhmm('2026-12-16 23:05:00')).toBe('23:05')
  })

  it('无法解析时报错', () => {
    expect(() => hhmm('05:30')).toThrow()
  })
})

describe('priceBands', () => {
  it('相邻同类时段合并为一个色带', () => {
    const bands = priceBands([
      slot('2026-12-16T07:50:00', 'valley'),
      slot('2026-12-16T07:55:00', 'valley'),
      slot('2026-12-16T08:00:00', 'flat'),
      slot('2026-12-16T10:00:00', 'peak'),
      slot('2026-12-16T10:05:00', 'peak'),
    ])
    expect(bands).toEqual([
      { type: 'valley', from: '07:50', to: '07:55' },
      { type: 'flat', from: '08:00', to: '08:00' },
      { type: 'peak', from: '10:00', to: '10:05' },
    ])
  })

  it('空输入返回空数组', () => {
    expect(priceBands([])).toEqual([])
  })
})

describe('savingText', () => {
  it('正数为节省，负数为多花', () => {
    expect(savingText(0.2683)).toBe('节省 26.8%')
    expect(savingText(-0.05)).toBe('多花 5.0%')
    expect(savingText(0)).toBe('节省 0.0%')
  })
})

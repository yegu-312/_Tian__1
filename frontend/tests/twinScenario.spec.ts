import { describe, expect, it } from 'vitest'
import { compareSchedule, forecastRisk } from '@/utils/twinScenario'

describe('数字孪生风险推演', () => {
  it('按未来序列计算最低溶氧和低氧时长', () => {
    expect(forecastRisk([{ doValue: 5 }, { doValue: 2.4 }, { doValue: 3.1 }], 2.5)).toEqual({
      minimumDo: 2.4, belowFloorMinutes: 1, band: 'critical',
    })
  })

  it('同一快照下优先选择安全且成本不高的方案', () => {
    const result = compareSchedule({
      feasible: true,
      fallback: false,
      safetyFloor: 2.5,
      baseline: { energyKwh: 3, cost: 3, runMinutes: 120, minDo: 2.2, minutesBelowFloor: 12, switches: 2, peakKwh: 2, valleyKwh: 1 },
      smart: { energyKwh: 3.2, cost: 2.4, runMinutes: 128, minDo: 3.1, minutesBelowFloor: 0, switches: 3, peakKwh: 1, valleyKwh: 2.2 },
    })
    expect(result.recommended).toBe('smart')
    expect(result.isolated).toBe(true)
  })

  it('调度器报告不可行时不把尝试方案推荐成安全方案', () => {
    const result = compareSchedule({
      feasible: false,
      fallback: false,
      safetyFloor: 2.5,
      baseline: { energyKwh: 2, cost: 1, runMinutes: 80, minDo: 2.1, minutesBelowFloor: 20, switches: 1, peakKwh: 1, valleyKwh: 1 },
      smart: { energyKwh: 3, cost: 2, runMinutes: 100, minDo: 2.0, minutesBelowFloor: 18, switches: 2, peakKwh: 1, valleyKwh: 2 },
    })
    expect(result.recommended).toBe('neither')
  })

  it('调度器回退到安全基线时尊重后端的明确选择', () => {
    const result = compareSchedule({
      feasible: true,
      fallback: true,
      safetyFloor: 2.5,
      baseline: { energyKwh: 2, cost: 1, runMinutes: 80, minDo: 3.0, minutesBelowFloor: 0, switches: 1, peakKwh: 1, valleyKwh: 1 },
      smart: { energyKwh: 2.1, cost: 1.1, runMinutes: 82, minDo: 3.2, minutesBelowFloor: 0, switches: 1, peakKwh: 1, valleyKwh: 1.1 },
    })
    expect(result.recommended).toBe('baseline')
  })
})

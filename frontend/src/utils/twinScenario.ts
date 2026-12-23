import type { DoPoint, ScheduleSummary, SmartSchedule } from '@/api/types'

export type RiskBand = 'safe' | 'watch' | 'critical'

export interface ForecastRisk {
  minimumDo: number
  belowFloorMinutes: number
  band: RiskBand
}

export interface ScenarioComparison {
  baseline: ForecastRisk
  smart: ForecastRisk
  recommended: 'baseline' | 'smart' | 'neither'
  isolated: true
}

/** 只读取快照或推演序列，给数字孪生界面提供一致的风险口径。 */
export function forecastRisk(points: Pick<DoPoint, 'doValue'>[], safetyFloor: number): ForecastRisk {
  if (points.length === 0) return { minimumDo: 0, belowFloorMinutes: 0, band: 'critical' }
  const minimumDo = Math.min(...points.map(point => point.doValue))
  const belowFloorMinutes = points.filter(point => point.doValue < safetyFloor).length
  const band: RiskBand = belowFloorMinutes > 0
    ? 'critical'
    : minimumDo < safetyFloor + 0.5 ? 'watch' : 'safe'
  return { minimumDo, belowFloorMinutes, band }
}

function summaryRisk(summary: ScheduleSummary, safetyFloor: number): ForecastRisk {
  const band: RiskBand = summary.minutesBelowFloor > 0
    ? 'critical'
    : summary.minDo < safetyFloor + 0.5 ? 'watch' : 'safe'
  return { minimumDo: summary.minDo, belowFloorMinutes: summary.minutesBelowFloor, band }
}

/** 调度结果是一次只读快照推演，返回可直接展示的推荐结论。 */
export function compareSchedule(plan: Pick<SmartSchedule, 'baseline' | 'smart' | 'safetyFloor' | 'feasible' | 'fallback'>): ScenarioComparison {
  const baseline = summaryRisk(plan.baseline, plan.safetyFloor)
  const smart = summaryRisk(plan.smart, plan.safetyFloor)
  const recommended = plan.fallback ? 'baseline' : plan.feasible ? 'smart' : 'neither'
  return { baseline, smart, recommended, isolated: true }
}

import { describe, expect, it } from 'vitest'
import { alertInsight } from '@/utils/alertInsight'

describe('alertInsight', () => {
  it('maps dissolved oxygen alerts to oxygen guidance', () => {
    const insight = alertInsight('do_safety_floor')
    expect(insight.metric).toBe('do')
    expect(insight.metricLabel).toBe('溶氧')
    expect(insight.actions[0]).toContain('增氧')
  })

  it('maps temperature, pH and ammonia alerts to their own metrics', () => {
    expect(alertInsight('temperature_high').metric).toBe('temperature')
    expect(alertInsight('ph_too_low').metric).toBe('ph')
    expect(alertInsight('ammonia_high').metric).toBe('ammonia')
  })

  it('falls back for unknown alert types', () => {
    const insight = alertInsight('unknown_alert')
    expect(insight.metric).toBe('other')
    expect(insight.actions.length).toBeGreaterThan(0)
  })
})

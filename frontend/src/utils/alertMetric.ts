import type { Alert } from '@/api/types'
import { alertInsight } from './alertInsight'

export interface AlertMetric {
  label: string
  value: string
}

const patterns: Record<string, RegExp> = {
  temperature: /水温\s*([\d.]+)/,
  ph: /pH\s*([\d.]+)/i,
  ammonia: /氨氮\s*([\d.]+)/,
}

const units: Record<string, string> = {
  temperature: ' ℃',
  ph: '',
  ammonia: ' mg/L',
}

/** 告警列表统一口径：不再把所有告警都显示成“溶氧”。 */
export function alertMetric(alert: Alert): AlertMetric {
  const insight = alertInsight(alert.alertType)

  if (insight.metric === 'do') {
    return {
      label: '溶氧',
      value: alert.doValue == null ? '—' : `${Number(alert.doValue).toFixed(2)} mg/L`,
    }
  }

  if (insight.metric === 'temperature' || insight.metric === 'ph' || insight.metric === 'ammonia') {
    const match = alert.message?.match(patterns[insight.metric])
    return {
      label: insight.metricLabel,
      value: match ? `${match[1]}${units[insight.metric] ?? ''}` : '—',
    }
  }

  return { label: alert.alertTypeDesc || '安全事件', value: '—' }
}

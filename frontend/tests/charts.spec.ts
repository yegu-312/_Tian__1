import { describe, expect, it } from 'vitest'
import dayjs from 'dayjs'
import {
  buildDoOption,
  buildHistoryOption,
  offsetToTime,
  toHistoryPoints,
} from '@/utils/charts'
import type { HistorySeries, Realtime } from '@/api/types'

function realtime(overrides: Partial<Realtime> = {}): Realtime {
  return {
    pondTime: '2026-11-27T04:00:00',
    currentDo: 5.2,
    temperature: 23.4,
    aeratorOn: false,
    paused: false,
    speed: 1,
    elapsedMinutes: 120,
    ph: 7.5,
    ammonia: 0.31,
    history: [
      { minuteOffset: 118, doValue: 5.4, temperature: 23.5, aeratorOn: true, ph: 7.5, ammonia: 0.31 },
      { minuteOffset: 119, doValue: 5.3, temperature: 23.4, aeratorOn: true, ph: 7.5, ammonia: 0.31 },
      { minuteOffset: 120, doValue: 5.2, temperature: 23.4, aeratorOn: false, ph: 7.5, ammonia: 0.31 },
    ],
    prediction: [
      { minuteOffset: 130, doValue: 4.8, temperature: 23.6, aeratorOn: false, ph: 7.5, ammonia: 0.31 },
    ],
    thresholds: { safetyFloor: 3, onThreshold: 4, offThreshold: 6 },
    temperatureStatus: { comfortMin: 18, comfortMax: 30, status: 'good', statusDesc: '适宜' },
    phStatus: { value: 7.5, statusCode: 'good', statusDesc: '适宜', comfortMin: 6.5, comfortMax: 8.5 },
    predictionNote: '仅供趋势参考',
    ...overrides,
  }
}

describe('仿真时间换算', () => {
  it('把相对分钟换算成鱼塘时钟', () => {
    // 当前 04:00，已运行 120 分钟 → 开塘时间 02:00
    const at0 = dayjs(offsetToTime('2026-11-27T04:00:00', 120, 0)).format('HH:mm')
    const at120 = dayjs(offsetToTime('2026-11-27T04:00:00', 120, 120)).format('HH:mm')
    expect(at0).toBe('02:00')
    expect(at120).toBe('04:00')
  })

  it('转换后的采样点保留原有指标', () => {
    const points = toHistoryPoints(realtime())
    expect(points).toHaveLength(3)
    expect(points[2].doValue).toBe(5.2)
    expect(points[0].time).toBe('2026-11-27T03:58:00')
  })
})

describe('溶氧主图配置', () => {
  it('包含实测与预测两条线及三条阈值线', () => {
    const option = buildDoOption(realtime())
    const series = option.series as Array<Record<string, unknown>>
    expect(series).toHaveLength(2)
    expect(series[0].name).toBe('溶氧')
    expect(series[1].name).toBe('预测')

    const markLine = series[0].markLine as { data: Array<{ name: string }> }
    expect(markLine.data.map((d) => d.name)).toEqual(['安全底线', '开机', '停机'])
  })

  it('关闭预测后只保留实测线', () => {
    const option = buildDoOption(realtime(), { showPrediction: false })
    expect((option.series as unknown[]).length).toBe(1)
  })

  it('增氧时段被合并成连续的 markArea 区间', () => {
    const option = buildDoOption(realtime())
    const series = option.series as Array<Record<string, unknown>>
    const markArea = series[0].markArea as { data: unknown[] }
    expect(markArea.data).toHaveLength(1)
  })

  it('空历史不会抛错', () => {
    const option = buildDoOption(realtime({ history: [], prediction: [] }))
    const series = option.series as Array<Record<string, unknown>>
    expect(series[0].data).toEqual([])
  })
})

describe('历史区间图配置', () => {
  const series: HistorySeries = {
    pondId: 1,
    pondName: '一号塘',
    from: '2026-11-26T00:00:00',
    to: '2026-11-27T00:00:00',
    currentPondTime: '2026-11-27T00:00:00',
    retentionDays: 31,
    bucketMinutes: 10,
    sampleCount: 3,
    summary: {
      avgDo: 5,
      minDo: 3.2,
      maxDo: 7.1,
      avgTemperature: 23,
      minTemperature: 22,
      maxTemperature: 24,
      aeratorMinutes: 120,
      lowDoMinutes: 10,
      onThreshold: 4,
      offThreshold: 6,
      safetyFloor: 3,
      avgPh: 7.5,
      minPh: 7.3,
      maxPh: 7.7,
    },
    points: [
      { time: '2026-11-26T23:00:00', doValue: 5, temperature: 23, aeratorOn: false, ph: 7.5, ammonia: 0.3 },
      { time: '2026-11-26T23:10:00', doValue: 4.5, temperature: 23, aeratorOn: true, ph: 7.5, ammonia: 0.3 },
      { time: '2026-11-26T23:20:00', doValue: 5.5, temperature: 23, aeratorOn: true, ph: 7.5, ammonia: 0.3 },
    ],
  }

  it('阈值线取自区间统计', () => {
    const option = buildHistoryOption(series)
    const first = (option.series as Array<Record<string, unknown>>)[0]
    const markLine = first.markLine as { data: Array<{ yAxis: number }> }
    expect(markLine.data.map((d) => d.yAxis)).toEqual([3, 4, 6])
  })

  it('只有一段增氧时长条', () => {
    const option = buildHistoryOption(series)
    const first = (option.series as Array<Record<string, unknown>>)[0]
    const markArea = first.markArea as { data: unknown[] }
    expect(markArea.data).toHaveLength(1)
  })
})

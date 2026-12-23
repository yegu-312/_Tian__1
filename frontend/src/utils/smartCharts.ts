/**
 * 智能调度页的图表配置。纯函数，便于单测；配色只取 plugins/echarts 的 chartColors。
 */
import type { EChartsOption } from 'echarts'
import type { PredictionReport, ScheduleSlot, SmartSchedule } from '@/api/types'
import { baseGrid, chartColors } from '@/plugins/echarts'

export interface PriceBand {
  type: ScheduleSlot['priceType']
  from: string
  to: string
}

const BAND_FILL: Record<ScheduleSlot['priceType'], string> = {
  peak: 'rgba(217, 74, 69, 0.08)',
  flat: 'rgba(0, 0, 0, 0)',
  valley: 'rgba(23, 166, 115, 0.10)',
}

export const PRICE_TEXT: Record<ScheduleSlot['priceType'], string> = {
  peak: '峰',
  flat: '平',
  valley: '谷',
}

/** `2026-12-16T05:30:00` → `05:30` */
export function hhmm(time: string): string {
  const match = /[T ](\d{2}:\d{2})/.exec(time)
  if (!match) throw new Error(`无法解析时间：${time}`)
  return match[1]
}

/** 把逐时间片的电价类型合并成连续区段，用作图表背景色带 */
export function priceBands(slots: ScheduleSlot[]): PriceBand[] {
  const bands: PriceBand[] = []
  for (const slot of slots) {
    const label = hhmm(slot.time)
    const last = bands[bands.length - 1]
    if (last && last.type === slot.priceType) {
      last.to = label
    } else {
      bands.push({ type: slot.priceType, from: label, to: label })
    }
  }
  return bands
}

/** 节省比例 → 展示文案；负数表示比基线更贵 */
export function savingText(ratio: number): string {
  const pct = (ratio * 100).toFixed(1)
  return ratio >= 0 ? `节省 ${pct}%` : `多花 ${pct.replace('-', '')}%`
}

export function scheduleOption(plan: SmartSchedule): EChartsOption {
  const labels = plan.slots.map((s) => hhmm(s.time))
  const bands = priceBands(plan.slots).filter((b) => b.type !== 'flat')
  return {
    grid: [
      { ...baseGrid, top: 36, bottom: 110 },
      { left: baseGrid.left, right: baseGrid.right, height: 44, bottom: 34 },
    ],
    tooltip: { trigger: 'axis' },
    legend: { top: 0, textStyle: { color: chartColors.ink } },
    axisPointer: { link: [{ xAxisIndex: 'all' }] },
    xAxis: [
      { type: 'category', data: labels, boundaryGap: false, axisLabel: { show: false }, axisLine: { lineStyle: { color: chartColors.axis } } },
      { type: 'category', data: labels, gridIndex: 1, boundaryGap: false, axisLabel: { color: chartColors.axis, interval: 35 }, axisLine: { lineStyle: { color: chartColors.axis } } },
    ],
    yAxis: [
      { type: 'value', name: 'mg/L', scale: true, axisLabel: { color: chartColors.axis }, splitLine: { lineStyle: { color: chartColors.grid } } },
      { type: 'value', gridIndex: 1, min: 0, max: 2, interval: 1, axisLabel: { formatter: (v: number) => (v === 1.5 ? '' : v === 1 ? '电价' : v === 0 ? '固定' : ''), color: chartColors.axis }, splitLine: { show: false } },
    ],
    series: [
      {
        name: '固定阈值 溶氧',
        type: 'line',
        showSymbol: false,
        data: plan.slots.map((s) => s.baselineDo),
        lineStyle: { width: 1.6, type: 'dashed', color: chartColors.muted },
        itemStyle: { color: chartColors.muted },
        markArea: {
          silent: true,
          data: bands.map((b) => [
            { xAxis: b.from, itemStyle: { color: BAND_FILL[b.type] }, name: PRICE_TEXT[b.type] + '电' },
            { xAxis: b.to },
          ]),
          label: { color: chartColors.muted, fontSize: 11 },
        },
      },
      {
        name: '电价感知 溶氧',
        type: 'line',
        showSymbol: false,
        data: plan.slots.map((s) => s.smartDo),
        lineStyle: { width: 2.2, color: chartColors.history },
        itemStyle: { color: chartColors.history },
        markLine: {
          silent: true,
          symbol: 'none',
          data: [
            { yAxis: plan.safetyFloor, name: '安全底线', lineStyle: { color: chartColors.floor } },
            { yAxis: plan.guardLine, name: '调度约束', lineStyle: { color: chartColors.on, type: 'dotted' } },
          ],
          label: { formatter: '{b} {c}', color: chartColors.ink, fontSize: 11 },
        },
      },
      {
        name: '电价感知 开机',
        type: 'line',
        step: 'end',
        xAxisIndex: 1,
        yAxisIndex: 1,
        showSymbol: false,
        data: plan.slots.map((s) => (s.smartOn ? 1.8 : 1)),
        lineStyle: { width: 1.5, color: chartColors.history },
        areaStyle: { color: chartColors.history, opacity: 0.18, origin: 1 },
      },
      {
        name: '固定阈值 开机',
        type: 'line',
        step: 'end',
        xAxisIndex: 1,
        yAxisIndex: 1,
        showSymbol: false,
        data: plan.slots.map((s) => (s.baselineOn ? 0.8 : 0)),
        lineStyle: { width: 1.5, color: chartColors.muted },
        areaStyle: { color: chartColors.muted, opacity: 0.18, origin: 0 },
      },
    ],
  }
}

/** 负荷敏感性：横轴为耗氧放大倍数，柱为节省比例，折线为两种策略的开机时长 */
export function sensitivityOption(plan: SmartSchedule): EChartsOption {
  const rows = plan.sensitivity
  return {
    grid: { ...baseGrid, top: 36, right: 52 },
    tooltip: { trigger: 'axis' },
    legend: { top: 0, textStyle: { color: chartColors.ink } },
    xAxis: {
      type: 'category',
      data: rows.map((r) => `${r.consumeFactor}×`),
      axisLabel: { color: chartColors.axis },
      axisLine: { lineStyle: { color: chartColors.axis } },
    },
    yAxis: [
      { type: 'value', name: '节省 %', axisLabel: { color: chartColors.axis }, splitLine: { lineStyle: { color: chartColors.grid } } },
      { type: 'value', name: '开机分钟', axisLabel: { color: chartColors.axis }, splitLine: { show: false } },
    ],
    series: [
      {
        name: '电费节省',
        type: 'bar',
        barMaxWidth: 28,
        data: rows.map((r) => ({
          value: Math.round(r.savingRatio * 1000) / 10,
          itemStyle: { color: r.safe ? chartColors.off : chartColors.floor },
        })),
      },
      { name: '固定阈值 开机', type: 'line', yAxisIndex: 1, data: rows.map((r) => r.baselineRunMinutes), lineStyle: { color: chartColors.muted, type: 'dashed' }, itemStyle: { color: chartColors.muted } },
      { name: '电价感知 开机', type: 'line', yAxisIndex: 1, data: rows.map((r) => r.smartRunMinutes), lineStyle: { color: chartColors.history }, itemStyle: { color: chartColors.history } },
    ],
  }
}

export function accuracyOption(report: PredictionReport): EChartsOption {
  return {
    grid: { ...baseGrid, top: 36 },
    tooltip: { trigger: 'axis' },
    legend: { top: 0, textStyle: { color: chartColors.ink } },
    xAxis: {
      type: 'category',
      data: report.series.map((p) => hhmm(p.time)),
      axisLabel: { color: chartColors.axis },
      axisLine: { lineStyle: { color: chartColors.axis } },
    },
    yAxis: { type: 'value', name: 'mg/L', scale: true, axisLabel: { color: chartColors.axis }, splitLine: { lineStyle: { color: chartColors.grid } } },
    series: [
      { name: '仿真历史', type: 'line', showSymbol: false, data: report.series.map((p) => p.actual), lineStyle: { width: 2, color: chartColors.history }, itemStyle: { color: chartColors.history } },
      { name: `已知开关回放 · ${report.seriesHorizon} 分钟`, type: 'line', showSymbol: false, data: report.series.map((p) => p.predicted), lineStyle: { width: 2, type: 'dashed', color: chartColors.prediction }, itemStyle: { color: chartColors.prediction } },
      { name: '开环固定开关预测', type: 'line', showSymbol: false, data: report.openLoopSeries.map((p) => p.predicted), lineStyle: { width: 1.6, type: 'dotted', color: chartColors.on }, itemStyle: { color: chartColors.on } },
    ],
  }
}

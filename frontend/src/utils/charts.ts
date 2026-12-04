import dayjs from 'dayjs'
import type { EChartsOption } from 'echarts'
import { baseGrid, chartColors } from '@/plugins/echarts'
import type {
  CostDaily,
  DoPoint,
  Electricity,
  HistoryPoint,
  HistorySeries,
  PhStatus,
  Realtime,
  TemperatureStatus,
} from '@/api/types'

/** 仿真坐标（相对开塘分钟数）换算成鱼塘时钟时间 */
export function offsetToTime(pondTime: string, elapsedMinutes: number, offset: number): number {
  return dayjs(pondTime).subtract(elapsedMinutes, 'minute').add(offset, 'minute').valueOf()
}

const axisCommon = {
  axisLine: { lineStyle: { color: chartColors.grid } },
  axisTick: { show: false },
  axisLabel: { color: chartColors.axis, fontSize: 11 },
  splitLine: { lineStyle: { color: chartColors.grid, type: 'dashed' as const } },
}

function timeAxis() {
  return {
    type: 'time' as const,
    ...axisCommon,
    minInterval: 60 * 60 * 1000,
    axisLabel: {
      ...axisCommon.axisLabel,
      formatter: '{HH}:{mm}',
      interval: 60 * 60 * 1000,
      hideOverlap: true,
    },
  }
}

function valueAxis(name: string, extra: Record<string, unknown> = {}) {
  return {
    type: 'value' as const,
    name,
    nameTextStyle: { color: chartColors.muted, fontSize: 11, padding: [0, 0, 4, 0] },
    scale: true,
    ...axisCommon,
    ...extra,
  }
}

function tooltip(unit: string) {
  return {
    trigger: 'axis' as const,
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderColor: '#dce9eb',
    borderWidth: 1,
    padding: 10,
    textStyle: { color: chartColors.ink, fontSize: 12 },
    axisPointer: { type: 'line' as const, lineStyle: { color: chartColors.axis } },
    valueFormatter: (value: unknown) =>
      value === null || value === undefined ? '—' : `${Number(value).toFixed(2)} ${unit}`,
  }
}

/** 增氧机开启时段，转成 markArea 的成对坐标 */
function aeratorBands(
  points: DoPoint[],
  pondTime: string,
  elapsed: number,
): Array<[{ xAxis: number }, { xAxis: number }]> {
  const bands: Array<[{ xAxis: number }, { xAxis: number }]> = []
  let start: number | null = null
  points.forEach((p, index) => {
    const t = p.pondTime ? dayjs(p.pondTime).valueOf() : offsetToTime(pondTime, elapsed, p.minuteOffset)
    if (p.aeratorOn && start === null) start = t
    if (!p.aeratorOn && start !== null) {
      bands.push([{ xAxis: start }, { xAxis: t }])
      start = null
    }
    if (index === points.length - 1 && start !== null) {
      bands.push([{ xAxis: start }, { xAxis: t }])
    }
  })
  return bands
}

/** 主图：溶氧历史 + 预测 + 三条阈值线 + 增氧时段底色 */
export function buildDoOption(data: Realtime, opts: { showPrediction?: boolean } = {}): EChartsOption {
  const history = [...(data.history ?? [])].sort((a, b) => a.minuteOffset - b.minuteOffset)
  const prediction = [...(data.prediction ?? [])].sort((a, b) => a.minuteOffset - b.minuteOffset)
  const { pondTime, elapsedMinutes } = data
  const toXY = (p: DoPoint) => [
    p.pondTime ? dayjs(p.pondTime).valueOf() : offsetToTime(pondTime, elapsedMinutes, p.minuteOffset),
    p.doValue,
  ]

  const showPrediction = opts.showPrediction !== false
  const bands = aeratorBands(history, pondTime, elapsedMinutes)

  // 实时接口偶尔会给出与历史不同基准的预测时间；统一把预测接到历史最后一点之后，
  // 避免两条线时间跨度相差数天，导致历史曲线被压成不可见。
  const lastHistory = history[history.length - 1]
  const lastHistoryTime = lastHistory
    ? lastHistory.pondTime
      ? dayjs(lastHistory.pondTime).valueOf()
      : offsetToTime(pondTime, elapsedMinutes, lastHistory.minuteOffset)
    : null
  const predictionStep = prediction.length > 1
    ? Math.max(1, prediction[1].minuteOffset - prediction[0].minuteOffset)
    : 1
  const predictionData = prediction.map((point, index) => {
    if (!lastHistoryTime || !Number.isFinite(lastHistoryTime)) return toXY(point)
    return [lastHistoryTime + (index + 1) * predictionStep * 60_000, point.doValue]
  })

  return {
    animationDuration: 240,
    grid: { ...baseGrid, top: 30, bottom: 30 },
    tooltip: tooltip('mg/L'),
    xAxis: timeAxis(),
    yAxis: valueAxis('溶氧 mg/L', { min: 0 }),
    series: [
      {
        name: '溶氧',
        type: 'line',
        showSymbol: false,
        smooth: 0.25,
        lineStyle: { width: 2, color: chartColors.history },
        itemStyle: { color: chartColors.history },
        areaStyle: {
          color: {
            type: 'linear',
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(11,145,205,0.20)' },
              { offset: 1, color: 'rgba(11,145,205,0.02)' },
            ],
          },
        },
        data: history.map(toXY),
        markLine: {
          silent: true,
          symbol: 'none',
          label: {
            formatter: (p: { name?: string }) => p.name ?? '',
            color: chartColors.muted,
            fontSize: 10,
            position: 'insideEndTop',
          },
          data: [
            {
              name: '安全底线',
              yAxis: data.thresholds.safetyFloor,
              lineStyle: { color: chartColors.floor, type: 'dashed', width: 1 },
            },
            {
              name: '开机',
              yAxis: data.thresholds.onThreshold,
              lineStyle: { color: chartColors.on, type: 'dashed', width: 1 },
            },
            {
              name: '停机',
              yAxis: data.thresholds.offThreshold,
              lineStyle: { color: chartColors.off, type: 'dashed', width: 1 },
            },
          ],
        },
        markArea: {
          silent: true,
          itemStyle: { color: 'rgba(11,145,205,0.07)' },
          data: bands,
        },
      },
      ...(showPrediction
        ? [
            {
              name: '预测',
              type: 'line' as const,
              showSymbol: false,
              smooth: 0.25,
              lineStyle: { width: 1.6, type: 'dashed' as const, color: chartColors.prediction },
              itemStyle: { color: chartColors.prediction },
              data: predictionData,
            },
          ]
        : []),
    ],
  }
}

/** 历史区间：溶氧曲线 + 增氧时段 + 阈值线（坐标是绝对时间） */
export function buildHistoryOption(series: HistorySeries): EChartsOption {
  const points = series.points ?? []
  const bands: Array<[{ xAxis: number }, { xAxis: number }]> = []
  let start: number | null = null
  points.forEach((p, index) => {
    const t = dayjs(p.time).valueOf()
    if (p.aeratorOn && start === null) start = t
    if (!p.aeratorOn && start !== null) {
      bands.push([{ xAxis: start }, { xAxis: t }])
      start = null
    }
    if (index === points.length - 1 && start !== null) bands.push([{ xAxis: start }, { xAxis: t }])
  })

  return {
    animationDuration: 220,
    dataZoom: [{ type: 'inside' }, { type: 'slider', height: 16, bottom: 6 }],
    grid: { ...baseGrid, bottom: 52 },
    tooltip: tooltip('mg/L'),
    xAxis: timeAxis(),
    yAxis: valueAxis('溶氧 mg/L', { min: 0 }),
    series: [
      {
        name: '溶氧',
        type: 'line',
        showSymbol: false,
        smooth: 0.2,
        lineStyle: { width: 1.8, color: chartColors.history },
        itemStyle: { color: chartColors.history },
        areaStyle: { color: 'rgba(11,145,205,0.13)' },
        data: points.map((p) => [dayjs(p.time).valueOf(), p.doValue]),
        markLine: {
          silent: true,
          symbol: 'none',
          label: { color: chartColors.muted, fontSize: 10, position: 'insideEndTop' },
          data: [
            {
              name: '安全底线',
              yAxis: series.summary.safetyFloor,
              lineStyle: { color: chartColors.floor, type: 'dashed', width: 1 },
            },
            {
              name: '开机',
              yAxis: series.summary.onThreshold,
              lineStyle: { color: chartColors.on, type: 'dashed', width: 1 },
            },
            {
              name: '停机',
              yAxis: series.summary.offThreshold,
              lineStyle: { color: chartColors.off, type: 'dashed', width: 1 },
            },
          ],
        },
        markArea: {
          silent: true,
          itemStyle: { color: 'rgba(11,145,205,0.07)' },
          data: bands,
        },
      },
    ],
  }
}

/** 把实时接口的相对分钟坐标，转成带绝对时间的点，便于统一按时间轴绘制 */
export function toHistoryPoints(data: Realtime): HistoryPoint[] {
  return (data.history ?? []).map((p) => ({
    time: dayjs(
      p.pondTime ?? offsetToTime(data.pondTime, data.elapsedMinutes, p.minuteOffset),
    ).format('YYYY-MM-DDTHH:mm:ss'),
    doValue: p.doValue,
    temperature: p.temperature,
    aeratorOn: p.aeratorOn,
    ph: p.ph,
    ammonia: p.ammonia,
  }))
}

/** 单指标趋势：水温 / pH / 氨氮 */
export function buildTrendOption(
  points: HistoryPoint[],
  key: 'temperature' | 'ph' | 'ammonia' | 'doValue',
  config: { name: string; color: string; unit: string; comfort?: [number, number] },
): EChartsOption {
  const xy = points.map((p) => [dayjs(p.time).valueOf(), Number(p[key])])

  const markLine = config.comfort
    ? {
        silent: true,
        symbol: 'none',
        lineStyle: { color: chartColors.axis, type: 'dotted' as const, width: 1 },
        label: { color: chartColors.muted, fontSize: 10 },
        data: [
          { yAxis: config.comfort[0], name: '下限' },
          { yAxis: config.comfort[1], name: '上限' },
        ],
      }
    : undefined

  return {
    animationDuration: 240,
    grid: { ...baseGrid, top: 24 },
    tooltip: tooltip(config.unit),
    xAxis: timeAxis(),
    yAxis: valueAxis(`${config.name} ${config.unit}`),
    series: [
      {
        name: config.name,
        type: 'line',
        showSymbol: false,
        smooth: 0.3,
        lineStyle: { width: 1.8, color: config.color },
        itemStyle: { color: config.color },
        areaStyle: { color: `${config.color}14` },
        data: xy,
        markLine,
      },
    ],
  }
}

/** 24 小时电价色带 + 当前小时指针 */
export function buildPriceOption(data: Electricity): EChartsOption {
  const periods = [...data.periods].sort((a, b) => a.startHour - b.startHour)
  return {
    animationDuration: 200,
    grid: { left: 40, right: 18, top: 24, bottom: 28 },
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(255,255,255,0.96)',
      borderColor: '#dce9eb',
      textStyle: { color: chartColors.ink, fontSize: 12 },
      formatter: (params: unknown) => {
        const list = params as Array<{ dataIndex: number; data: number }>
        const hour = list[0]?.dataIndex ?? 0
        const period = periods.find((p) => hour >= p.startHour && hour < p.endHour)
        return `${String(hour).padStart(2, '0')}:00 · ${period?.periodDesc ?? '—'}<br/>${Number(
          data.hourlyPrices[hour] ?? 0,
        ).toFixed(3)} 元/kWh`
      },
    },
    xAxis: {
      type: 'category',
      data: Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, '0')}`),
      ...axisCommon,
      splitLine: { show: false },
    },
    yAxis: valueAxis('元/kWh'),
    series: [
      {
        type: 'bar',
        barWidth: '68%',
        data: data.hourlyPrices.map((price, hour) => {
          const period = periods.find((p) => hour >= p.startHour && hour < p.endHour)
          const color =
            period?.periodType === 'peak'
              ? chartColors.floor
              : period?.periodType === 'valley'
                ? chartColors.off
                : chartColors.on
          return { value: price, itemStyle: { color, borderRadius: [3, 3, 0, 0] } }
        }),
      },
    ],
  }
}

/** 最近 7 天电费构成 */
export function buildCostOption(daily: CostDaily[]): EChartsOption {
  return {
    animationDuration: 240,
    grid: { ...baseGrid, bottom: 26 },
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(255,255,255,0.96)',
      borderColor: '#dce9eb',
      textStyle: { color: chartColors.ink, fontSize: 12 },
    },
    legend: {
      right: 0,
      top: 0,
      itemWidth: 8,
      itemHeight: 8,
      textStyle: { color: chartColors.muted, fontSize: 11 },
    },
    xAxis: {
      type: 'category',
      data: daily.map((d) => d.date.slice(5)),
      ...axisCommon,
      splitLine: { show: false },
    },
    yAxis: valueAxis('元'),
    series: [
      {
        name: '峰',
        type: 'bar',
        stack: 'cost',
        barWidth: '52%',
        itemStyle: { color: chartColors.floor },
        data: daily.map((d) => Number(d.peakCost)),
      },
      {
        name: '平',
        type: 'bar',
        stack: 'cost',
        itemStyle: { color: chartColors.on },
        data: daily.map((d) => Number(d.flatCost)),
      },
      {
        name: '谷',
        type: 'bar',
        stack: 'cost',
        itemStyle: { color: chartColors.off, borderRadius: [3, 3, 0, 0] },
        data: daily.map((d) => Number(d.valleyCost)),
      },
    ],
  }
}

/** 指标分析页：折线 / 柱状 / 散点 / 分布 */
export function buildMetricLine(
  points: HistoryPoint[],
  key: 'doValue' | 'temperature' | 'ph' | 'ammonia',
  name: string,
  color: string,
  unit: string,
): EChartsOption {
  return {
    animationDuration: 200,
    dataZoom: [{ type: 'inside' }],
    grid: { ...baseGrid, bottom: 26 },
    tooltip: tooltip(unit),
    xAxis: timeAxis(),
    yAxis: valueAxis(`${name} ${unit}`),
    series: [
      {
        name,
        type: 'line',
        showSymbol: false,
        smooth: 0.25,
        lineStyle: { color, width: 1.8 },
        itemStyle: { color },
        data: points.map((p) => [dayjs(p.time).valueOf(), Number(p[key])]),
      },
    ],
  }
}

export function buildMetricBar(
  points: HistoryPoint[],
  key: 'doValue' | 'temperature' | 'ph' | 'ammonia',
  name: string,
  color: string,
  unit: string,
): EChartsOption {
  return {
    animationDuration: 200,
    dataZoom: [{ type: 'inside' }],
    grid: { ...baseGrid, bottom: 26 },
    tooltip: tooltip(unit),
    xAxis: {
      type: 'category',
      data: points.map((p) => dayjs(p.time).format('HH:mm')),
      ...axisCommon,
      splitLine: { show: false },
    },
    yAxis: valueAxis(`${name} ${unit}`),
    series: [
      {
        name,
        type: 'bar',
        barWidth: '62%',
        itemStyle: { color, borderRadius: [2, 2, 0, 0] },
        data: points.map((p) => Number(p[key])),
      },
    ],
  }
}

export function buildScatter(
  points: HistoryPoint[],
  key: 'doValue' | 'temperature' | 'ph' | 'ammonia',
  name: string,
  unit: string,
): EChartsOption {
  return {
    animationDuration: 200,
    grid: { ...baseGrid, bottom: 26 },
    tooltip: {
      trigger: 'item',
      backgroundColor: 'rgba(255,255,255,0.96)',
      borderColor: '#dce9eb',
      textStyle: { color: chartColors.ink, fontSize: 12 },
      formatter: (param: unknown) => {
        const p = param as { data: [number, number] }
        return `${dayjs(p.data[0]).format('MM-DD HH:mm')}<br/>${name} ${p.data[1].toFixed(2)} ${unit}`
      },
    },
    xAxis: { ...timeAxis(), splitLine: { show: false } },
    yAxis: valueAxis(`${name} ${unit}`),
    series: [
      {
        type: 'scatter',
        symbolSize: 6,
        itemStyle: { color: chartColors.history, opacity: 0.7 },
        data: points.map((p) => [dayjs(p.time).valueOf(), Number(p[key])]),
      },
    ],
  }
}

export function buildHistogram(
  points: HistoryPoint[],
  key: 'doValue' | 'temperature' | 'ph' | 'ammonia',
  name: string,
  color: string,
  unit: string,
  binCount = 12,
): EChartsOption {
  const values = points.map((p) => Number(p[key])).filter((v) => Number.isFinite(v))
  if (!values.length) return {}
  const min = Math.min(...values)
  const max = Math.max(...values)
  const width = (max - min) / binCount || 1
  const bins = Array.from({ length: binCount }, (_, i) => ({
    label: (min + width * i).toFixed(1),
    count: 0,
  }))
  values.forEach((v) => {
    const index = Math.min(binCount - 1, Math.floor((v - min) / width))
    bins[index].count += 1
  })

  return {
    animationDuration: 200,
    grid: { ...baseGrid, bottom: 26 },
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(255,255,255,0.96)',
      borderColor: '#dce9eb',
      textStyle: { color: chartColors.ink, fontSize: 12 },
      formatter: (params: unknown) => {
        const list = params as Array<{ dataIndex: number; value: number }>
        const item = list[0]
        return `${bins[item.dataIndex].label} ${unit} 附近<br/>${item.value} 个采样点`
      },
    },
    xAxis: {
      type: 'category',
      data: bins.map((b) => b.label),
      name: `${name} ${unit}`,
      nameTextStyle: { color: chartColors.muted, fontSize: 11 },
      ...axisCommon,
      splitLine: { show: false },
    },
    yAxis: valueAxis('采样点'),
    series: [
      {
        type: 'bar',
        barWidth: '88%',
        itemStyle: { color, borderRadius: [2, 2, 0, 0] },
        data: bins.map((b) => b.count),
      },
    ],
  }
}

/** 告警级别分布小环图 */
export function buildLevelPie(
  counts: Record<string, number>,
  options: { borderColor?: string } = {},
): EChartsOption {
  const tone: Record<string, string> = {
    urgent: chartColors.floor,
    critical: chartColors.floor,
    warn: chartColors.on,
    info: '#2f7fe0',
  }
  const label: Record<string, string> = {
    urgent: '紧急',
    critical: '紧急',
    warn: '警告',
    info: '提示',
  }
  return {
    tooltip: { trigger: 'item' },
    series: [
      {
        type: 'pie',
        radius: ['58%', '80%'],
        avoidLabelOverlap: true,
        itemStyle: { borderColor: options.borderColor ?? '#fff', borderWidth: 2 },
        label: { show: false },
        data: Object.entries(counts).map(([level, value]) => ({
          name: label[level] ?? level,
          value,
          itemStyle: { color: tone[level] ?? chartColors.axis },
        })),
      },
    ],
  }
}

export type { TemperatureStatus, PhStatus }

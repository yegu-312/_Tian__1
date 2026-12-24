/**
 * 鱼塘数字孪生的数据 → 视觉映射。
 * 模拟状态驱动以下视觉提示，颜色与鱼群位置均为示意。
 * - 水色：溶氧压力
 * - 鱼群深度：溶氧压力（缺氧时上浮 = 浮头）
 * - 叶轮转速、水花：增氧机开关
 * - 太阳高度、亮度：鱼塘时间
 */
import dayjs from 'dayjs'
import type { DoPoint, Realtime } from '@/api/types'
import { doLevel, type DoLevel } from '@/utils/format'

export interface TwinState {
  doValue: number
  /** 0 = 溶氧充足，1 = 已跌破安全底线 */
  stress: number
  level: DoLevel
  aeratorOn: boolean
  temperature: number
  ph: number
  /** 0 = 黑夜，1 = 正午 */
  daylight: number
  pondHour: number
}

export type Rgb = [number, number, number]

/** 溶氧健康时的水色与缺氧时的水色（缺氧水体偏黄绿、浑浊） */
const HEALTHY_WATER: Rgb = [0.012, 0.132, 0.125]
const HYPOXIC_WATER: Rgb = [0.133, 0.151, 0.054]

/** 示范塘型的镜头适用范围。档案原值照常展示。 */
export function visualDepth(avgDepth?: number | null) {
  return Math.max(1.5, Math.min(5, avgDepth ?? 2.6))
}
/** 鱼群在健康状态下的平均深度（0 = 水面，1 = 塘底） */
const CALM_DEPTH = 0.58
const SURFACE_DEPTH = 0.06

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

/** 溶氧压力：高于开机阈值为 0，跌到安全底线为 1，中间线性过渡 */
export function doStress(doValue: number, safetyFloor: number, onThreshold: number): number {
  if (onThreshold <= safetyFloor) return doValue <= safetyFloor ? 1 : 0
  return clamp01((onThreshold - doValue) / (onThreshold - safetyFloor))
}

export function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  const k = clamp01(t)
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
}

export function waterColor(stress: number): Rgb {
  return mixRgb(HEALTHY_WATER, HYPOXIC_WATER, stress)
}

/** 鱼群目标深度：压力越大越靠近水面 */
export function fishDepth(stress: number): number {
  return CALM_DEPTH + (SURFACE_DEPTH - CALM_DEPTH) * clamp01(stress)
}

/** 从后端时间串（`yyyy-MM-ddTHH:mm:ss` 或带空格）取出小时数，含分钟小数 */
export function pondHourOf(pondTime: string): number {
  const match = /[T ](\d{1,2}):(\d{2})/.exec(pondTime)
  if (!match) throw new Error(`无法解析鱼塘时间：${pondTime}`)
  return Number(match[1]) + Number(match[2]) / 60
}

/** 日照系数：6 点日出、18 点日落，正弦曲线，夜间为 0 */
export function daylightAt(hour: number): number {
  if (hour <= 6 || hour >= 18) return 0
  return Math.sin((Math.PI * (hour - 6)) / 12)
}

type Snapshot = Pick<Realtime, 'currentDo' | 'thresholds' | 'temperature' | 'aeratorOn' | 'pondTime' | 'ph' | 'elapsedMinutes'>

/** 预测偏移是仿真累计分钟。后端未推算氨氮，不把占位值当成预测。 */
export function toTwinState(live: Snapshot, point?: DoPoint) {
  const { safetyFloor, onThreshold } = live.thresholds
  const ahead = point ? point.minuteOffset - live.elapsedMinutes : 0
  const pondTime = point?.pondTime ?? (point ? dayjs(live.pondTime).add(ahead, 'minute').format('YYYY-MM-DDTHH:mm:ss') : live.pondTime)
  const pondHour = pondHourOf(pondTime)
  const doValue = point?.doValue ?? live.currentDo
  return {
    ahead, pondTime, doValue,
    stress: doStress(doValue, safetyFloor, onThreshold),
    level: doLevel(doValue, safetyFloor),
    aeratorOn: point?.aeratorOn ?? live.aeratorOn,
    temperature: point?.temperature ?? live.temperature,
    ph: point?.ph ?? live.ph,
    daylight: daylightAt(pondHour),
    pondHour,
  } satisfies TwinState & { ahead: number; pondTime: string }
}

/** 场景背后的天空渐变：白天水天蓝，夜里深蓝 */
const SKY_DAY: [Rgb, Rgb] = [
  [213, 236, 249],
  [245, 251, 255],
]
const SKY_NIGHT: [Rgb, Rgb] = [
  [16, 28, 56],
  [38, 58, 92],
]

export function skyGradient(daylight: number): string {
  const [top, bottom] = [0, 1].map((i) => mixRgb(SKY_NIGHT[i], SKY_DAY[i], daylight).map(Math.round))
  return `linear-gradient(180deg, rgb(${top.join(' ')}) 0%, rgb(${bottom.join(' ')}) 100%)`
}

/** 把一组数值压成 SVG polyline 的 points，用于探头弹窗里的迷你曲线 */
export function sparkline(values: number[], width: number, height: number): string {
  if (values.length < 2) return ''
  const min = Math.min(...values)
  const span = Math.max(...values) - min || 1
  const step = width / (values.length - 1)
  return values
    .map((v, i) => `${(i * step).toFixed(1)},${(height - ((v - min) / span) * height).toFixed(1)}`)
    .join(' ')
}

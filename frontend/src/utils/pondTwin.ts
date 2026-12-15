/**
 * 鱼塘数字孪生的数据 → 视觉映射。
 * 3D 场景里每个视觉元素都只从这里取值，保证「看到的」与「测到的」一一对应：
 * - 水色、分层：溶氧压力
 * - 鱼群深度：溶氧压力（缺氧时上浮 = 浮头）
 * - 叶轮转速、水花：增氧机开关
 * - 太阳高度、亮度：鱼塘时间
 */
import type { Realtime } from '@/api/types'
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
const HEALTHY_WATER: Rgb = [0.13, 0.62, 0.78]
const HYPOXIC_WATER: Rgb = [0.42, 0.5, 0.27]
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

export function toTwinState(live: Realtime): TwinState {
  const { safetyFloor, onThreshold } = live.thresholds
  const pondHour = pondHourOf(live.pondTime)
  return {
    doValue: live.currentDo,
    stress: doStress(live.currentDo, safetyFloor, onThreshold),
    level: doLevel(live.currentDo, safetyFloor),
    aeratorOn: live.aeratorOn,
    temperature: live.temperature,
    ph: live.ph,
    daylight: daylightAt(pondHour),
    pondHour,
  }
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

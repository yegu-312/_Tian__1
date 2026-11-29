import dayjs from 'dayjs'

export function num(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—'
  return Number(value).toFixed(digits)
}

export function int(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—'
  return String(Math.round(Number(value)))
}

export function money(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—'
  return `¥${Number(value).toFixed(2)}`
}

export function kwh(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—'
  return `${Number(value).toFixed(2)} kWh`
}

/** 分钟数转「x 小时 y 分」 */
export function duration(minutes: number | null | undefined): string {
  if (!minutes || minutes < 1) return '0 分'
  const total = Math.round(minutes)
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h <= 0) return `${m} 分`
  return m === 0 ? `${h} 小时` : `${h} 小时 ${m} 分`
}

export function dateTime(value: string | null | undefined): string {
  if (!value) return '—'
  return dayjs(value).format('MM-DD HH:mm')
}

export function fullDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  return dayjs(value).format('YYYY-MM-DD HH:mm')
}

export function timeOfDay(value: string | null | undefined): string {
  if (!value) return '—'
  return dayjs(value).format('HH:mm')
}

export function clockTime(value: string | null | undefined): string {
  if (!value) return '—'
  return dayjs(value).format('HH:mm:ss')
}

export function dateOnly(value: string | null | undefined): string {
  if (!value) return '—'
  return dayjs(value).format('MM-DD')
}

export type DoLevel = 'good' | 'warn' | 'bad'

/** 溶氧分级：与后端告警阈值保持一致的通俗口径 */
export function doLevel(value: number | null | undefined, floor = 3): DoLevel {
  const v = Number(value ?? 0)
  if (v < floor) return 'bad'
  if (v < floor + 2) return 'warn'
  return 'good'
}

export const doTone: Record<DoLevel, { text: string; tone: string }> = {
  good: { text: '正常', tone: 'success' },
  warn: { text: '偏低', tone: 'warning' },
  bad: { text: '危险', tone: 'danger' },
}

export function priceTypeOf(type: string): { label: string; color: string } {
  if (type === 'peak') return { label: '峰', color: 'var(--price-peak)' }
  if (type === 'valley') return { label: '谷', color: 'var(--price-valley)' }
  return { label: '平', color: 'var(--price-flat)' }
}

/** 告警级别：后端用 urgent / warn / info */
export function alertTone(level: string): string {
  if (level === 'urgent' || level === 'critical') return 'danger'
  if (level === 'warn') return 'warning'
  return 'info'
}

export function alertLevelText(level: string): string {
  if (level === 'urgent' || level === 'critical') return '紧急'
  if (level === 'warn') return '警告'
  return '提示'
}

export function download(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

import { describe, expect, it } from 'vitest'
import {
  alertTone,
  dateTime,
  doLevel,
  duration,
  money,
  num,
  priceTypeOf,
  timeOfDay,
} from '@/utils/format'

describe('数值格式化', () => {
  it('保留指定小数位', () => {
    expect(num(5.916)).toBe('5.92')
    expect(num(5.916, 3)).toBe('5.916')
    expect(num(0, 0)).toBe('0')
  })

  it('空值统一显示为破折号', () => {
    expect(num(null)).toBe('—')
    expect(num(undefined)).toBe('—')
    expect(num(Number.NaN)).toBe('—')
  })

  it('电费带货币符号', () => {
    expect(money(12.345)).toBe('¥12.35')
    expect(money(null)).toBe('—')
  })
})

describe('时长换算', () => {
  it('分钟转小时分钟', () => {
    expect(duration(0)).toBe('0 分')
    expect(duration(45)).toBe('45 分')
    expect(duration(60)).toBe('1 小时')
    expect(duration(135)).toBe('2 小时 15 分')
  })

  it('空值视为 0', () => {
    expect(duration(null)).toBe('0 分')
  })
})

describe('时间格式化', () => {
  it('按本地时间输出短格式', () => {
    expect(dateTime('2026-11-27T04:21:00')).toBe('11-27 04:21')
    expect(timeOfDay('2026-11-27T04:21:00')).toBe('04:21')
  })

  it('空时间显示破折号', () => {
    expect(dateTime(null)).toBe('—')
    expect(timeOfDay('')).toBe('—')
  })
})

describe('溶氧分级', () => {
  it('按安全底线划分三级', () => {
    expect(doLevel(2, 3)).toBe('bad')
    expect(doLevel(4, 3)).toBe('warn')
    expect(doLevel(6, 3)).toBe('good')
  })

  it('threshold 可配置', () => {
    expect(doLevel(4, 5)).toBe('bad')
    expect(doLevel(6, 5)).toBe('warn')
  })
})

describe('展示映射', () => {
  it('告警级别映射到色调', () => {
    expect(alertTone('critical')).toBe('danger')
    expect(alertTone('warn')).toBe('warning')
    expect(alertTone('info')).toBe('info')
  })

  it('电价类型映射中文', () => {
    expect(priceTypeOf('peak').label).toBe('峰')
    expect(priceTypeOf('valley').label).toBe('谷')
    expect(priceTypeOf('flat').label).toBe('平')
  })
})

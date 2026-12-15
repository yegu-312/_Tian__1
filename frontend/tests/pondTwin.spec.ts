import { describe, expect, it } from 'vitest'
import {
  daylightAt,
  doStress,
  fishDepth,
  pondHourOf,
  skyGradient,
  sparkline,
  waterColor,
} from '@/utils/pondTwin'

describe('doStress', () => {
  it('高于开机阈值为 0，跌破安全底线为 1', () => {
    expect(doStress(6, 3, 5)).toBe(0)
    expect(doStress(2.5, 3, 5)).toBe(1)
  })

  it('阈值之间线性过渡', () => {
    expect(doStress(4, 3, 5)).toBeCloseTo(0.5)
  })

  it('阈值配置倒挂时退化为底线二值判断', () => {
    expect(doStress(3.5, 4, 4)).toBe(1)
    expect(doStress(4.5, 4, 4)).toBe(0)
  })
})

describe('鱼群深度与水色', () => {
  it('缺氧越严重鱼群越靠近水面', () => {
    expect(fishDepth(1)).toBeLessThan(fishDepth(0.5))
    expect(fishDepth(0.5)).toBeLessThan(fishDepth(0))
  })

  it('压力超出范围时被钳制', () => {
    expect(fishDepth(2)).toBe(fishDepth(1))
    expect(waterColor(-1)).toEqual(waterColor(0))
  })
})

describe('鱼塘时间与日照', () => {
  it('同时兼容 T 分隔与空格分隔', () => {
    expect(pondHourOf('2026-12-16T05:30:00')).toBeCloseTo(5.5)
    expect(pondHourOf('2026-12-16 18:45:00')).toBeCloseTo(18.75)
  })

  it('无法解析时直接报错，不静默回落', () => {
    expect(() => pondHourOf('bad')).toThrow()
  })

  it('夜间为 0，正午为 1', () => {
    expect(daylightAt(3)).toBe(0)
    expect(daylightAt(20)).toBe(0)
    expect(daylightAt(12)).toBeCloseTo(1)
  })

  it('天空渐变随日照变化', () => {
    expect(skyGradient(1)).toContain('rgb(213 236 249)')
    expect(skyGradient(0)).toContain('rgb(16 28 56)')
  })
})

describe('sparkline', () => {
  it('首尾落在画布两端，最大值在顶部', () => {
    expect(sparkline([1, 3, 2], 100, 50)).toBe('0.0,50.0 50.0,0.0 100.0,25.0')
  })

  it('不足两点不画线，常数序列不除零', () => {
    expect(sparkline([1], 100, 50)).toBe('')
    expect(sparkline([2, 2], 100, 50)).toBe('0.0,50.0 100.0,50.0')
  })
})

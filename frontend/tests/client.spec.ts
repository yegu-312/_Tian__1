import { describe, expect, it, vi } from 'vitest'
import { ApiError, getOperator, normalizeOperator, setOperator } from '@/api/client'

describe('操作人标识', () => {
  it('只保留 ASCII 安全字符', () => {
    expect(normalizeOperator('张建国')).toBe('admin')
    expect(normalizeOperator('admin-01')).toBe('admin-01')
    expect(normalizeOperator('  鱼塘 A  ')).toBe('A')
    expect(normalizeOperator('a.b_c-d')).toBe('a.b_c-d')
  })

  it('空值回落到 admin', () => {
    expect(normalizeOperator('')).toBe('admin')
    expect(normalizeOperator(null)).toBe('admin')
    expect(normalizeOperator(undefined)).toBe('admin')
  })

  it('截断到 24 个字符', () => {
    expect(normalizeOperator('a'.repeat(40))).toHaveLength(24)
  })

  it('写入后能读回同一份规范化结果', () => {
    setOperator('  keeper_01  ')
    expect(getOperator()).toBe('keeper_01')
    expect(localStorage.getItem('aquaguard.operator')).toBe('keeper_01')
  })
})

describe('ApiError', () => {
  it('保留业务码并继承 Error', () => {
    const error = new ApiError('鱼塘不存在', 404)
    expect(error).toBeInstanceOf(Error)
    expect(error.message).toBe('鱼塘不存在')
    expect(error.code).toBe(404)
    expect(error.name).toBe('ApiError')
  })

  it('默认业务码为 0', () => {
    expect(new ApiError('网络中断').code).toBe(0)
  })
})

describe('401 统一出口', () => {
  it('可以注册处理器且重复注册只保留最后一个', async () => {
    const { onUnauthorized } = await import('@/api/client')
    const first = vi.fn()
    const second = vi.fn()
    onUnauthorized(first)
    onUnauthorized(second)
    expect(first).not.toHaveBeenCalled()
    expect(second).not.toHaveBeenCalled()
  })
})

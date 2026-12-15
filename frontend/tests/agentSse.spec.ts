import { describe, expect, it } from 'vitest'
import { parseSseBlock } from '@/api'

describe('parseSseBlock', () => {
  it('解析后端的文本事件', () => {
    expect(parseSseBlock('event:text\ndata:{"text":"溶氧 9.0"}')).toEqual({
      event: 'text',
      data: { text: '溶氧 9.0' },
    })
  })

  it('解析工具进度与待确认操作，兼容 CRLF', () => {
    const tool = parseSseBlock('event:tool\r\ndata:{"name":"get_pond_realtime","label":"查询实时数据","status":"done","ok":true}')
    expect(tool).toMatchObject({ event: 'tool', data: { label: '查询实时数据', status: 'done', ok: true } })

    const pending = parseSseBlock(
      'event:pending_action\ndata:{"id":"a1","tool":"set_aerator","title":"开启增氧机","description":"2 档","expiresAt":"x"}',
    )
    expect(pending).toMatchObject({ event: 'pending_action', data: { id: 'a1', title: '开启增氧机' } })
  })

  it('解析错误事件，data 前的单个空格可选', () => {
    expect(parseSseBlock('event: error\ndata: {"message":"Key 无效"}')).toEqual({
      event: 'error',
      data: { message: 'Key 无效' },
    })
  })

  it('未约定的事件或缺少 data 返回 null', () => {
    expect(parseSseBlock('event:ping\ndata:{}')).toBeNull()
    expect(parseSseBlock('event:text')).toBeNull()
    expect(parseSseBlock('')).toBeNull()
  })

  it('约定事件的 data 损坏时直接报错，不静默吞掉', () => {
    expect(() => parseSseBlock('event:text\ndata:{bad')).toThrow()
  })
})

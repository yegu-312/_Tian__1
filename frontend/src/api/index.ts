import { http } from './client'
import type { AgentEvent, AgentStatus } from './types'

export const agentApi = {
  brief: (pondId: number, scenario: 'current' | 'summer') =>
    http.get<string>('/agent/brief', { params: { pondId, scenario } }),
  status: () => http.get<AgentStatus>('/agent/status'),
  history: (limit = 20) => http.get<unknown[]>('/agent/history', { params: { limit } }),
  reset: () => http.post<void>('/agent/reset'),
  reject: (actionId: string) => http.post<void>('/agent/reject', { actionId }),
  /** 流式对话：SSE，按事件回调（文本、工具进度、待确认操作、结束、错误） */
  chat: (message: string, pondId: number | null, onEvent: (event: AgentEvent) => void) =>
    streamAgent('/api/agent/chat', { message, pondId }, onEvent),
  /** 确认执行一条待确认的写操作，执行结果同样以 SSE 返回 */
  confirm: (actionId: string, onEvent: (event: AgentEvent) => void) =>
    streamAgent('/api/agent/confirm', { actionId }, onEvent),
}

const AGENT_EVENTS = new Set<AgentEvent['event']>(['text', 'tool', 'pending_action', 'done', 'error'])

/**
 * 解析一个 SSE 事件块（以空行分隔）。
 * 非后端约定的事件名返回 null；约定事件的 data 不是合法 JSON 时直接抛错，不静默吞掉。
 */
export function parseSseBlock(block: string): AgentEvent | null {
  let name = 'message'
  const data: string[] = []
  for (const line of block.split(/\r?\n/)) {
    if (line.startsWith('event:')) name = line.slice(6).trim()
    else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''))
  }
  if (!AGENT_EVENTS.has(name as AgentEvent['event']) || !data.length) return null
  return { event: name, data: JSON.parse(data.join('\n')) } as AgentEvent
}

/** 用 fetch 读 SSE 流，避免 axios 对流的缓冲 */
async function streamAgent(url: string, body: unknown, onEvent: (event: AgentEvent) => void) {
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
  })

  if (!resp.ok || !resp.body || !resp.headers.get('Content-Type')?.includes('text/event-stream')) {
    const isJson = resp.headers.get('Content-Type')?.includes('application/json')
    const data = isJson ? ((await resp.json()) as { message?: string }) : null
    throw new Error(data?.message || `请求失败（HTTP ${resp.status}）`)
  }

  const reader = resp.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const blocks = buffer.split(/\r?\n\r?\n/)
    buffer = blocks.pop() ?? ''
    for (const block of blocks) {
      const event = parseSseBlock(block)
      if (event) onEvent(event)
    }
  }
  const tail = parseSseBlock(buffer)
  if (tail) onEvent(tail)
}

export * from './types'
export { ApiError, getOperator, normalizeOperator, setOperator, onUnauthorized } from './client'
export { authApi, systemApi } from './auth'
export { adminApi } from './admin'

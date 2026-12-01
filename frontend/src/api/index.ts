import { http } from './client'
import type { AgentStatus } from './types'

export const agentApi = {
  status: () => http.get<AgentStatus>('/agent/status'),
  history: (limit = 20) => http.get<unknown[]>('/agent/history', { params: { limit } }),
  reset: () => http.post<void>('/agent/reset'),
  reject: (actionId: string) => http.post<void>('/agent/reject', { actionId }),
  /** 流式对话：SSE，逐段返回 assistant 文本 */
  chat: (message: string, pondId: number | null, onDelta: (text: string) => void) =>
    streamChat(message, pondId, onDelta),
}

/** 用 fetch 读 SSE 流，避免 axios 对流的缓冲 */
async function streamChat(message: string, pondId: number | null, onDelta: (text: string) => void) {
  const resp = await fetch('/api/agent/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ message, pondId }),
  })

  if (!resp.ok || !resp.body) {
    let msg = '请求失败'
    try {
      const data = await resp.json()
      if (data?.message) msg = data.message
    } catch {
      /* ignore */
    }
    throw new Error(msg)
  }

  const reader = resp.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const chunks = buffer.split('\n\n')
    buffer = chunks.pop() ?? ''
    for (const chunk of chunks) {
      const lines = chunk.split('\n')
      for (const line of lines) {
        if (!line.startsWith('data:')) continue
        const payload = line.slice(5).trim()
        if (!payload || payload === '[DONE]') continue
        try {
          const json = JSON.parse(payload)
          const delta = json?.text ?? json?.delta ?? json?.content ?? ''
          if (delta) onDelta(delta)
        } catch {
          /* 非 JSON 的 data 直接忽略 */
        }
      }
    }
  }
}

export * from './types'
export { ApiError, getOperator, normalizeOperator, setOperator, onUnauthorized } from './client'
export { authApi, systemApi } from './auth'
export { adminApi } from './admin'

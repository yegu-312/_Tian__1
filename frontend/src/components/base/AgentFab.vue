<script setup lang="ts">
/* ==== AquaGuard · 智能助手悬浮气泡 ====
 * 右下角悬浮入口，聊天式交互，流式输出。
 * 特别擅长：结合分时电价与增氧档位给出省电建议。
 */
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { usePondStore } from '@/stores/pond'
import { agentApi, type AgentEvent, type AgentPendingAction } from '@/api'
import AppIcon from '@/components/base/AppIcon.vue'

interface ToolStep {
  label: string
  done: boolean
  ok: boolean
  summary: string
}

interface Msg {
  role: 'user' | 'assistant'
  content: string
  tools?: ToolStep[]
  /** 写操作需要用户确认；resolved 后按钮消失 */
  action?: AgentPendingAction & { state: 'pending' | 'running' | 'confirmed' | 'rejected' | 'uncertain' }
  error?: boolean
}

const pondStore = usePondStore()

const open = ref(false)
const messages = ref<Msg[]>([])
const input = ref('')
const sending = ref(false)
const ready = ref(true)
const readyTip = ref('')

const bodyEl = ref<HTMLElement | null>(null)

const route = useRoute()
const suggestions = computed(() => [
  route.name === 'alerts' ? '最近一次告警是什么原因？对照设备动作和恢复记录。' : '结合孪生解释当前风险和未来一小时溶氧走势',
  '对比基线与智能调度，今天怎么增氧更省电？',
  '如果高温高密度，调度方案还安全吗？',
  '回测有多少样本，预测值能信到什么程度？',
])
watch(() => pondStore.activeId, () => {
  messages.value = []
  input.value = ''
})
const hasPending = computed(() => messages.value.some(m => m.action?.state === 'pending'))
async function brief(scenario: 'current' | 'summer') {
  const id = pondStore.activeId
  if (!id || sending.value) return
  sending.value = true
  push({ role: 'user', content: scenario === 'current' ? '当前塘口值守简报' : '高温高密度情景推演' })
  try {
    const content = await agentApi.brief(id, scenario)
    if (pondStore.activeId === id) push({ role:'assistant', content })
  } catch (e) {
    if (pondStore.activeId === id) push({ role:'assistant', content: e instanceof Error ? e.message : '简报生成失败', error:true })
  } finally { sending.value = false }
}
async function reset() {
  try {
    await agentApi.reset()
    messages.value = []
    await checkStatus()
  } catch (e) { push({role:'assistant',content: String(e),error:true}) }
}

function toggle() {
  open.value = !open.value
  if (open.value) {
    nextTick(() => scrollToBottom())
  }
}

function scrollToBottom() {
  nextTick(() => {
    if (bodyEl.value) bodyEl.value.scrollTop = bodyEl.value.scrollHeight
  })
}

function push(msg: Msg) {
  messages.value.push(msg)
  scrollToBottom()
}

function sendPreset(text: string) {
  input.value = text
  send()
}

async function send() {
  const text = input.value.trim()
  if (!text || sending.value || hasPending.value || !ready.value) return
  input.value = ''
  push({ role: 'user', content: text })

  await runStream((onEvent) => agentApi.chat(text, pondStore.activeId ?? null, onEvent))
}

/** 开一条助手消息，把 SSE 事件写进去。必须改数组里的响应式代理，流式文字才会逐字刷新 */
async function runStream(start: (onEvent: (event: AgentEvent) => void) => Promise<void>) {
  sending.value = true
  push({ role: 'assistant', content: '', tools: [] })
  const assistant = messages.value[messages.value.length - 1]

  let completed = false
  let executed = false
  try {
    await start((event) => {
      applyEvent(assistant, event)
      if (event.event === 'done') {
        completed = true
        executed = event.data.reason === 'executed'
      }
    })
    if (!completed && !assistant.error) throw new Error('连接中断，请核对最新状态。')
    if (!assistant.content && !assistant.action && !assistant.error) assistant.content = '（无回复）'
  } catch (e) {
    assistant.error = true
    assistant.content = e instanceof Error ? e.message : String(e)
  } finally {
    sending.value = false
    scrollToBottom()
  }
  return executed
}

function applyEvent(msg: Msg, event: AgentEvent) {
  switch (event.event) {
    case 'text':
      msg.content += event.data.text
      break
    case 'tool': {
      const tools = (msg.tools ??= [])
      const { label, status, ok, summary } = event.data
      if (status === 'start') {
        tools.push({ label, done: false, ok: true, summary: '' })
        break
      }
      const step = tools.find((t) => t.label === label && !t.done)
      const result = { label, done: true, ok: ok ?? true, summary: summary ?? '' }
      if (step) Object.assign(step, result)
      else tools.push(result)
      break
    }
    case 'pending_action':
      msg.action = { ...event.data, state: 'pending' }
      break
    case 'error':
      msg.error = true
      msg.content += (msg.content ? '\n' : '') + event.data.message
      break
    case 'done':
      break
  }
  scrollToBottom()
}

async function confirmAction(msg: Msg) {
  const action = msg.action!
  action.state = 'running'
  const executed = await runStream((onEvent) => agentApi.confirm(action.id, onEvent))
  action.state = executed ? 'confirmed' : 'uncertain'
}

async function rejectAction(msg: Msg) {
  const action = msg.action!
  action.state = 'running'
  try {
    await agentApi.reject(action.id)
    action.state = 'rejected'
  } catch (e) {
    action.state = 'pending'
    push({ role: 'assistant', content: e instanceof Error ? e.message : String(e), error: true })
  }
}

async function checkStatus() {
  try {
    const status = await agentApi.status()
    ready.value = status.enabled && status.configured
    readyTip.value = ready.value ? '' : '模型未配置，可使用本地简报'
  } catch {
    ready.value = false
    readyTip.value = 'AI 助手服务不可用'
  }
}

onMounted(checkStatus)
</script>

<template>
  <div class="agent-fab" :class="{ 'is-open': open }">
    <!-- 气泡按钮 -->
    <button class="fab-btn" type="button" :title="readyTip || '智能助手'" @click="toggle">
      <AppIcon v-if="!open" name="chat" :size="22" />
      <AppIcon v-else name="close" :size="20" />
    </button>

    <!-- 聊天面板 -->
    <Transition name="pop">
      <div v-if="open" class="agent-panel">
        <div class="agent-head">
          <div class="agent-head-icon"><AppIcon name="gauge" :size="16" /></div>
          <div class="grow">
            <div class="agent-title">智能助手</div>
            <div class="agent-sub">{{ pondStore.activeName }} · {{ ready ? 'DeepSeek' : readyTip }}</div>
          </div>
          <button class="clear" :disabled="sending" @click="reset">新对话</button>
        </div>
        <div v-if="pondStore.activeId" class="briefs">
          <button class="agent-chip" :disabled="sending" @click="brief('current')">值守简报</button>
          <button class="agent-chip" :disabled="sending" @click="brief('summer')">高温推演</button>
          <RouterLink v-if="route.name!=='twin'" :to="{path:'/twin',query:{pondId:pondStore.activeId}}">看孪生 ›</RouterLink>
          <RouterLink v-else to="/smart">看调度 ›</RouterLink>
        </div>
        <div ref="bodyEl" class="agent-body">
          <div v-if="!messages.length" class="agent-welcome">
            <div class="agent-welcome-title">我是你的鱼塘助手</div>
            <p class="agent-welcome-desc">
              上方简报与推演在本地计算。自由提问会将问题和所需业务数据发送给 DeepSeek，设备操作需另行确认。
            </p>
            <div v-if="ready" class="agent-suggestions">
              <button
                v-for="s in suggestions"
                :key="s"
                class="agent-chip"
                type="button"
                @click="sendPreset(s)"
              >
                {{ s }}
              </button>
            </div>
          </div>

          <div v-for="(m, i) in messages" :key="i" class="agent-msg" :data-role="m.role">
            <div class="agent-stack">
              <ul v-if="m.tools?.length" class="agent-tools">
                <li v-for="(t, j) in m.tools" :key="j" :class="{ fail: t.done && !t.ok }">
                  {{ t.done ? (t.ok ? '✓' : '✗') : '…' }} {{ t.label }}<span v-if="t.summary"> · {{ t.summary }}</span>
                </li>
              </ul>
              <div v-if="m.content" class="agent-bubble" :class="{ 'is-error': m.error }">{{ m.content }}</div>
              <div v-if="m.action" class="agent-action">
                <strong>{{ m.action.title }}</strong>
                <p>{{ m.action.description }}</p>
                <div v-if="m.action.state === 'pending'" class="agent-action-btns">
                  <button type="button" class="btn btn-primary btn-sm" :disabled="sending" @click="confirmAction(m)">
                    确认执行
                  </button>
                  <button type="button" class="btn btn-sm" :disabled="sending" @click="rejectAction(m)">取消</button>
                </div>
                <span v-else class="agent-action-state">
                  {{ { running: '处理中…', confirmed: '已确认执行', rejected: '已取消', uncertain: '未确认成功，请核对实际状态' }[m.action.state] }}
                </span>
              </div>
            </div>
          </div>

          <div v-if="sending && !messages[messages.length - 1]?.content" class="agent-msg" data-role="assistant">
            <div class="agent-bubble agent-typing"><span class="dot" /><span class="dot" /><span class="dot" /></div>
          </div>
        </div>

        <div class="agent-input">
          <textarea
            v-model="input"
            class="agent-textarea"
            rows="1"
            :disabled="!ready || hasPending" :placeholder="hasPending ? '请先确认或取消操作' : ready ? '说说你想了解的塘口问题…' : '模型不可用，可使用本地简报'"
            @keydown.enter.exact.prevent="send"
          />
          <button class="btn btn-primary btn-sm" aria-label="发送消息" :disabled="!ready || hasPending || sending || !input.trim()" @click="send">
            <AppIcon name="play" :size="13" />
          </button>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.clear { background:transparent; color:inherit; border:1px solid currentColor; padding:4px 8px; border-radius:8px; cursor:pointer; white-space:nowrap }
.briefs { display:flex; align-items:center; gap:6px; padding:10px 12px; color:var(--primary-strong); font-size:12px; flex-wrap:wrap }
.briefs a { margin-left:auto }
.agent-panel { color:var(--ink); text-align:left; font-size:14px }

.agent-fab {
  position: fixed;
  right: 22px;
  bottom: 22px;
  z-index: 150;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 12px;
}

.fab-btn {
  width: 52px;
  height: 52px;
  border-radius: 50%;
  border: none;
  cursor: pointer;
  display: grid;
  place-items: center;
  color: var(--on-primary, #fff);
  background: var(--primary, #12657a);
  box-shadow: 0 8px 24px rgba(18, 101, 122, 0.35);
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}

.fab-btn:hover {
  transform: translateY(-2px);
  box-shadow: 0 12px 28px rgba(18, 101, 122, 0.45);
}

.agent-panel {
  width: 410px;
  max-width: calc(100vw - 32px);
  height: 620px;
  max-height: calc(100vh - 120px);
  display: flex;
  flex-direction: column;
  border-radius: 16px;
  background: var(--surface, #fff);
  border: 1px solid var(--border, #e3eaec);
  box-shadow: 0 20px 60px rgba(15, 43, 50, 0.2);
  overflow: hidden;
}

.agent-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 16px;
  background: var(--primary, #12657a);
  color: #fff;
}

.agent-head-icon {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  background: rgba(255, 255, 255, 0.16);
}

.agent-title {
  font-size: 14px;
  font-weight: 600;
}

.agent-sub {
  font-size: 11px;
  opacity: 0.8;
}

.agent-body {
  flex: 1;
  overflow-y: auto;
  padding: 14px 14px 8px;
}

.agent-welcome {
  text-align: center;
  padding: 20px 8px;
}

.agent-welcome-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--ink, #0f2b32);
  margin-bottom: 6px;
}

.agent-welcome-desc {
  margin: 0 0 16px;
  font-size: 12.5px;
  line-height: 1.7;
  color: var(--muted, #6b8189);
}

.agent-suggestions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: center;
}

.agent-chip {
  padding: 7px 12px;
  border-radius: 999px;
  border: 1px solid var(--border, #e3eaec);
  background: var(--surface, #fff);
  font-size: 12px;
  color: var(--ink-2);
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s;
}

.agent-chip:hover {
  border-color: var(--primary, #12657a);
  color: var(--primary, #12657a);
}

.agent-msg {
  display: flex;
  margin-bottom: 10px;
}

.agent-msg[data-role='user'] {
  justify-content: flex-end;
}

.agent-msg[data-role='assistant'] {
  justify-content: flex-start;
}

.agent-bubble {
  max-width: 82%;
  padding: 9px 13px;
  border-radius: 14px;
  font-size: 13px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-word;
}

.agent-msg[data-role='user'] .agent-bubble {
  background: var(--primary, #12657a);
  color: #fff;
  border-bottom-right-radius: 4px;
}

.agent-msg[data-role='assistant'] .agent-bubble {
  background: var(--surface-3, #eef3f4);
  color: var(--ink, #0f2b32);
  border-bottom-left-radius: 4px;
}

.agent-typing {
  display: flex;
  gap: 4px;
  align-items: center;
  padding: 13px 16px;
}

.agent-typing .dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--muted, #6b8189);
  animation: blink 1.2s infinite;
}

.agent-typing .dot:nth-child(2) {
  animation-delay: 0.2s;
}

.agent-typing .dot:nth-child(3) {
  animation-delay: 0.4s;
}

@keyframes blink {
  0%, 80%, 100% { opacity: 0.3; }
  40% { opacity: 1; }
}

.agent-input {
  display: flex;
  gap: 8px;
  align-items: flex-end;
  padding: 10px 12px;
  border-top: 1px solid var(--border, #e3eaec);
}

.agent-textarea {
  flex: 1;
  resize: none;
  border: 1px solid var(--border, #e3eaec);
  border-radius: 10px;
  padding: 9px 12px;
  font-size: 13px;
  line-height: 1.5;
  outline: none;
  font-family: inherit;
  max-height: 120px;
  background: var(--surface, #fff);
  color: var(--ink, #0f2b32);
}

.agent-textarea:focus {
  border-color: var(--primary, #12657a);
}

.agent-stack {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-width: 82%;
}

.agent-msg[data-role='user'] .agent-stack {
  align-items: flex-end;
}

.agent-stack .agent-bubble {
  max-width: 100%;
}

.agent-msg[data-role='assistant'] .agent-bubble.is-error {
  background: var(--danger-soft);
  color: var(--danger);
}

.agent-tools {
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 11.5px;
  line-height: 1.6;
  color: var(--muted);
}

.agent-tools .fail {
  color: var(--danger);
}

.agent-action {
  padding: 10px 12px;
  border: 1px solid var(--border-strong);
  border-left: 3px solid var(--warning);
  border-radius: 10px;
  background: var(--warning-soft);
  font-size: 12.5px;
  color: var(--ink);
}

.agent-action p {
  margin: 4px 0 8px;
  line-height: 1.6;
  color: var(--ink-2);
  white-space: pre-wrap;
}

.agent-action-btns {
  display: flex;
  gap: 8px;
}

.agent-action-state {
  font-size: 12px;
  color: var(--muted);
}

.pop-enter-active,
.pop-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.pop-enter-from,
.pop-leave-to {
  opacity: 0;
  transform: translateY(12px) scale(0.97);
}
</style>

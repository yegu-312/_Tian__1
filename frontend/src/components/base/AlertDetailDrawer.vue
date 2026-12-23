<script setup lang="ts">
import { computed } from 'vue'
import type { Alert } from '@/api/types'
import { alertInsight } from '@/utils/alertInsight'
import { alertTone, dateTime, num } from '@/utils/format'
import AppIcon from './AppIcon.vue'
import DetailDrawer from './DetailDrawer.vue'

const props = defineProps<{ alert: Alert | null }>()
const emit = defineEmits<{ close: [] }>()

const insight = computed(() => (props.alert ? alertInsight(props.alert.alertType) : null))

const measuredValue = computed(() => {
  const alert = props.alert
  if (!alert || !insight.value) return '—'
  if (insight.value.metric === 'do') return `${num(alert.doValue)} mg/L`
  const patterns: Record<string, RegExp> = {
    temperature: /([\d.]+)\s*℃/,
    ph: /pH\s*([\d.]+)/i,
    ammonia: /氨氮\s*([\d.]+)/,
  }
  const pattern = patterns[insight.value.metric]
  const match = pattern ? alert.message.match(pattern) : null
  return match ? `${match[1]}${insight.value.metric === 'temperature' ? ' ℃' : insight.value.metric === 'ph' ? '' : ' mg/L'}` : '见告警描述'
})

const location = computed(() => {
  if (!props.alert) return ''
  return [props.alert.addressCity, props.alert.addressCounty].filter(Boolean).join(' · ') || '—'
})
</script>

<template>
  <DetailDrawer
    :open="Boolean(alert)"
    :title="alert?.pondName || `鱼塘 #${alert?.pondId ?? ''}`"
    :subtitle="alert?.alertTypeDesc"
    width="520px"
    @close="emit('close')"
  >
    <template v-if="alert && insight">
      <div class="alert-summary" :data-metric="insight.metric">
        <div class="metric-icon"><AppIcon :name="insight.icon" :size="18" /></div>
        <div class="grow">
          <div class="row" style="gap: 7px; flex-wrap: wrap">
            <strong>{{ insight.metricLabel }}</strong>
            <span class="pill" :data-tone="alertTone(alert.level)">{{ alert.levelDesc }}</span>
            <span class="pill" :data-tone="alert.status === 'pending' ? 'warning' : 'muted'">
              {{ alert.statusDesc }}
            </span>
          </div>
          <p>{{ alert.message }}</p>
        </div>
      </div>

      <section class="detail-block">
        <div class="block-label">为什么会告警</div>
        <div class="reason-line">
          <span>触发规则</span>
          <strong>{{ insight.rule }}</strong>
        </div>
        <div v-if="insight.metric !== 'other'" class="reason-line">
          <span>当前{{ insight.metricLabel }}</span>
          <strong class="mono">{{ measuredValue }}</strong>
        </div>
        <p class="muted small">平台在 {{ dateTime(alert.pondTime) }} 的采样中检测到异常，并生成这条告警。</p>
      </section>

      <section class="detail-block">
        <div class="block-label">可能影响</div>
        <p class="body-text">{{ insight.impact }}</p>
      </section>

      <section class="detail-block">
        <div class="block-label">建议动作</div>
        <ol class="action-list">
          <li v-for="action in insight.actions" :key="action">{{ action }}</li>
        </ol>
      </section>

      <section class="detail-block">
        <div class="block-label">告警上下文</div>
        <div class="kv-grid">
          <div><span>鱼塘</span><strong>{{ alert.pondName || `#${alert.pondId}` }}</strong></div>
          <div><span>地区</span><strong>{{ location }}</strong></div>
          <div><span>鱼塘时间</span><strong>{{ dateTime(alert.pondTime) }}</strong></div>
          <div><span>确认人</span><strong>{{ alert.ackBy || '尚未确认' }}</strong></div>
          <div v-if="alert.ackTime"><span>确认时间</span><strong>{{ dateTime(alert.ackTime) }}</strong></div>
          <div v-if="alert.recoveredPondTime"><span>恢复时间</span><strong>{{ dateTime(alert.recoveredPondTime) }}</strong></div>
          <div v-if="alert.recoverySeconds != null"><span>持续时长</span><strong>{{ Math.round(alert.recoverySeconds / 60) }} 分钟</strong></div>
          <div v-if="alert.handledBy"><span>处置人</span><strong>{{ alert.handledBy }}</strong></div>
          <div v-if="alert.handledAt"><span>处置时间</span><strong>{{ dateTime(alert.handledAt) }}</strong></div>
        </div>
        <p v-if="alert.handlingNote" class="handling-note">处置记录：{{ alert.handlingNote }}</p>
      </section>
    </template>

    <template #footer>
      <button class="btn" @click="emit('close')">关闭</button>
    </template>
  </DetailDrawer>
</template>

<style scoped>
.alert-summary {
  display: flex;
  gap: 12px;
  padding: 14px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--surface-2);
}

.metric-icon {
  width: 34px;
  height: 34px;
  flex: none;
  display: grid;
  place-items: center;
  border-radius: 10px;
  color: var(--primary-strong);
  background: color-mix(in srgb, var(--primary) 12%, transparent);
}

.alert-summary[data-metric='do'] .metric-icon { color: #0d7aa8; }
.alert-summary[data-metric='temperature'] .metric-icon { color: #d1812d; }
.alert-summary[data-metric='ph'] .metric-icon { color: #7b61c9; }
.alert-summary[data-metric='ammonia'] .metric-icon { color: #3c9b74; }

.alert-summary p {
  margin: 7px 0 0;
  color: var(--ink);
  line-height: 1.6;
}

.detail-block {
  padding: 18px 0;
  border-bottom: 1px solid var(--border);
}

.detail-block:last-child {
  border-bottom: none;
}

.block-label {
  margin-bottom: 10px;
  font-size: 12px;
  font-weight: 650;
  color: var(--ink-2);
  letter-spacing: 0.04em;
}

.reason-line {
  display: flex;
  justify-content: space-between;
  gap: 18px;
  padding: 7px 0;
  font-size: 13px;
}

.reason-line span { color: var(--ink-2); }
.reason-line strong { text-align: right; color: var(--ink); }

.body-text {
  margin: 0;
  color: var(--ink);
  line-height: 1.7;
}

.action-list {
  margin: 0;
  padding-left: 20px;
  color: var(--ink);
  line-height: 1.9;
}

.kv-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.kv-grid div {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 13px;
}

.kv-grid span { color: var(--ink-2); }
.kv-grid strong { color: var(--ink); font-weight: 550; }
</style>

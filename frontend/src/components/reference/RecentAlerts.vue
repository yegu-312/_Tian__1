<script setup lang="ts">
import type { Alert } from '@/api/types'
import { alertTone, dateTime } from '@/utils/format'
import AssetIcon from '@/components/reference/AssetIcon.vue'

interface Props {
  alerts: Alert[]
  pending: number
}

const props = defineProps<Props>()

const emit = defineEmits<{ more: [] }>()

function levelTone(level: string) {
  return alertTone(level)
}
</script>

<template>
  <div class="alerts glass-card">
    <header class="head">
      <div class="title">
        <AssetIcon name="bell" :size="20" class="title-icon" />
        <h3>最新告警</h3>
      </div>
      <button type="button" class="more" @click="emit('more')">更多 ›</button>
    </header>

    <ul v-if="alerts.length" class="list">
      <li v-for="alert in alerts" :key="alert.id">
        <span class="pill" :data-tone="levelTone(alert.level)">{{ alert.levelDesc }}</span>
        <div class="body">
          <div class="message">{{ alert.message }}</div>
          <div class="meta">{{ alert.pondName }} · {{ dateTime(alert.pondTime) }}</div>
        </div>
        <span class="status">{{ alert.statusDesc }}</span>
      </li>
    </ul>

    <div v-else class="empty">
      <AssetIcon name="check-circle" :size="40" class="empty-icon" />
      <strong>当前没有告警</strong>
      <span>鱼塘指标均在安全范围内</span>
    </div>

    <footer class="foot">
      <span class="foot-label">待处理</span>
      <b class="foot-value">{{ pending }}</b>
      <span class="foot-unit">条</span>
    </footer>
  </div>
</template>

<style scoped>
.alerts {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 22px 24px;
}

.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.title {
  display: flex;
  align-items: center;
  gap: 10px;
}

.title-icon {
  color: var(--danger);
}

.title h3 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--ink);
}

.more {
  border: none;
  background: transparent;
  color: var(--primary-strong);
  font-family: inherit;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
}

.more:hover {
  color: var(--primary);
}

.list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  flex: 1;
}

.list li {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  border-radius: var(--radius-md);
  background: rgba(245, 251, 255, 0.7);
  border: 1px solid var(--glass-border);
}

.pill {
  flex-shrink: 0;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--tone, var(--info));
  background: var(--tone-soft, var(--info-soft));
}

.body {
  flex: 1;
  min-width: 0;
}

.message {
  font-size: 14.5px;
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.meta {
  margin-top: 3px;
  font-size: 12.5px;
  color: var(--muted);
}

.status {
  flex-shrink: 0;
  font-size: 12.5px;
  color: var(--ink-2);
}

.empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 24px 0;
  text-align: center;
}

.empty-icon {
  color: var(--success);
  opacity: 0.5;
  margin-bottom: 6px;
}

.empty strong {
  font-size: 15px;
  color: var(--ink-2);
}

.empty span {
  font-size: 13px;
  color: var(--muted);
}

.foot {
  display: flex;
  align-items: baseline;
  gap: 6px;
  padding-top: 12px;
  border-top: 1px solid var(--glass-border);
}

.foot-label {
  font-size: 13px;
  color: var(--muted);
}

.foot-value {
  font-size: 22px;
  font-weight: 700;
  color: var(--danger);
  font-variant-numeric: tabular-nums;
}

.foot-unit {
  font-size: 13px;
  color: var(--muted);
}
</style>

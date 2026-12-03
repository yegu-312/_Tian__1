<script setup lang="ts">
import type { Alert } from '@/api/types'
import { alertTone, dateTime } from '@/utils/format'
import AssetIcon from '@/components/reference/AssetIcon.vue'

interface Props {
  alerts: Alert[]
}

defineProps<Props>()

const emit = defineEmits<{ more: [] }>()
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
      <li v-for="alert in alerts" :key="alert.id" :title="alert.message">
        <div class="body">
          <div class="message">{{ alert.pondName || '鱼塘' }} · {{ alert.alertTypeDesc }}</div>
          <div class="meta">{{ dateTime(alert.pondTime) }}</div>
        </div>
        <span class="pill" :data-tone="alertTone(alert.level)">{{ alert.levelDesc }}</span>
      </li>
    </ul>

    <div v-else class="empty">
      <AssetIcon name="check-circle" :size="40" class="empty-icon" />
      <strong>当前没有告警</strong>
      <span>鱼塘指标均在安全范围内</span>
    </div>
  </div>
</template>

<style scoped>
.alerts {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px;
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
  font-size: 16px;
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
  gap: 0;
  flex: 1;
  justify-content: flex-start;
}

.list li {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 0;
  border-bottom: 1px solid var(--glass-border);
}

.list li:last-child {
  border-bottom: none;
}

.pill {
  flex-shrink: 0;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--tone, var(--info));
  background: var(--tone-soft, var(--info-soft));
}

.body {
  flex: 1;
  min-width: 0;
}

.message {
  font-size: 13.5px;
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.meta {
  margin-top: 2px;
  font-size: 11.5px;
  color: var(--muted);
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

</style>

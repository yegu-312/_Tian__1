<script setup lang="ts">
import { computed } from 'vue'
import AssetIcon from '@/components/reference/AssetIcon.vue'

interface Props {
  title: string
  value: string | number
  unit?: string
  icon?: string
  status?: 'good' | 'warning' | 'danger' | 'info'
  hint?: string
}

const props = withDefaults(defineProps<Props>(), {
  unit: '',
  icon: 'droplet',
  status: 'info',
  hint: '',
})

const statusText = computed(
  () => ({ good: '正常', warning: '注意', danger: '异常', info: '监测中' })[props.status],
)
</script>

<template>
  <article class="metric" :data-status="status">
    <header class="head">
      <span class="icon"><AssetIcon :name="icon" :size="20" /></span>
      <span class="title">{{ title }}</span>
      <span class="state">{{ statusText }}</span>
    </header>

    <div class="value">
      <span class="number">{{ value }}</span>
      <span v-if="unit" class="unit">{{ unit }}</span>
    </div>

    <p v-if="hint" class="hint">{{ hint }}</p>
  </article>
</template>

<style scoped>
.metric {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 20px 22px;
  border-radius: var(--radius);
  background: var(--glass);
  border: 1px solid var(--glass-border);
  box-shadow: var(--shadow-md);
  backdrop-filter: blur(14px) saturate(125%);
  -webkit-backdrop-filter: blur(14px) saturate(125%);
  transition: transform var(--transition-fast), box-shadow var(--transition-fast);
}

.metric:hover {
  transform: translateY(-3px);
  box-shadow: var(--shadow-lg);
}

.head {
  display: flex;
  align-items: center;
  gap: 9px;
}

.icon {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border-radius: 11px;
  background: linear-gradient(140deg, var(--sky-50), var(--sky-200));
  color: var(--primary-strong);
}

.metric[data-status='good'] .icon {
  background: linear-gradient(140deg, #eafaf3, #cdf0e2);
  color: var(--success);
}

.metric[data-status='warning'] .icon {
  background: linear-gradient(140deg, #fff6e7, #fbe4bf);
  color: var(--warning);
}

.metric[data-status='danger'] .icon {
  background: linear-gradient(140deg, #fdeeee, #f8d5d6);
  color: var(--danger);
}

.title {
  flex: 1;
  min-width: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--ink-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.state {
  flex-shrink: 0;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--info);
  background: var(--info-soft);
}

.metric[data-status='good'] .state {
  color: var(--success);
  background: var(--success-soft);
}

.metric[data-status='warning'] .state {
  color: var(--warning);
  background: var(--warning-soft);
}

.metric[data-status='danger'] .state {
  color: var(--danger);
  background: var(--danger-soft);
}

.value {
  display: flex;
  align-items: baseline;
  gap: 6px;
}

.number {
  font-size: 34px;
  font-weight: 700;
  line-height: 1.1;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}

.unit {
  font-size: 14px;
  font-weight: 500;
  color: var(--muted);
}

.hint {
  margin: 0;
  font-size: 13px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

@media (max-width: 1400px) {
  .number {
    font-size: 30px;
  }
}
</style>

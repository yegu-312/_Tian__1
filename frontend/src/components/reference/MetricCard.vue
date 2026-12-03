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

    <svg class="spark" viewBox="0 0 180 42" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 29 C 24 14, 42 38, 68 24 S 112 10, 138 22 S 166 31, 180 18" />
      <path d="M0 36 C 30 24, 52 40, 82 31 S 124 20, 180 32" class="spark-2" />
    </svg>
  </article>
</template>

<style scoped>
.metric {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 14px 16px 16px;
  overflow: hidden;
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
  width: 30px;
  height: 30px;
  flex-shrink: 0;
  border-radius: 9px;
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
  font-size: 14px;
  font-weight: 600;
  color: var(--ink-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.state {
  flex-shrink: 0;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11.5px;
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
  font-size: 28px;
  font-weight: 700;
  line-height: 1.1;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}

.unit {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--muted);
}

.hint {
  position: relative;
  z-index: 1;
  margin: 0 0 8px;
  font-size: 12px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.spark {
  position: absolute;
  left: 0;
  right: 0;
  bottom: -3px;
  width: 100%;
  height: 28px;
  color: var(--info);
  opacity: 0.4;
  pointer-events: none;
}

.spark path {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
}

.spark .spark-2 {
  opacity: 0.55;
}

.metric[data-status='good'] .spark {
  color: var(--success);
}

.metric[data-status='warning'] .spark {
  color: var(--warning);
}

.metric[data-status='danger'] .spark {
  color: var(--danger);
}

@media (max-width: 1400px) {
  .number {
    font-size: 25px;
  }
}
</style>

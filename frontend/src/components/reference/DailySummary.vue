<script setup lang="ts">
import { computed } from 'vue'
import type { ElectricityCost } from '@/api/types'
import { money, num } from '@/utils/format'
import AssetIcon from '@/components/reference/AssetIcon.vue'

interface Props {
  cost: ElectricityCost | null
}

const props = defineProps<Props>()

const emit = defineEmits<{ more: [] }>()

const today = computed(() => props.cost?.today ?? null)

const aeratorText = computed(() => {
  const value = props.cost
  if (!value) return '—'
  if (!value.aeratorOn) return '已停机'
  return value.gear ? `运行中 · ${value.gear} 档` : '运行中'
})

const cards = computed(() => {
  const value = today.value
  return [
    {
      key: 'energy',
      icon: 'bolt',
      title: '今日用电',
      value: value ? num(value.energyKwh, 2) : '—',
      unit: 'kWh',
    },
    {
      key: 'cost',
      icon: 'wallet',
      title: '今日电费',
      value: value ? money(value.cost) : '—',
      unit: '',
    },
    {
      key: 'runtime',
      icon: 'clock',
      title: '运行时长',
      value: value ? num(value.runtimeMinutes / 60, 1) : '—',
      unit: 'h',
    },
  ]
})
</script>

<template>
  <div class="summary glass-card">
    <header class="head">
      <div class="title">
        <AssetIcon name="chart" :size="20" class="title-icon" />
        <h3>今日数据概览</h3>
      </div>
      <button type="button" class="more" @click="emit('more')">更多 ›</button>
    </header>

    <div class="cards">
      <div v-for="card in cards" :key="card.key" class="cell">
        <div class="cell-head">
          <AssetIcon :name="card.icon" :size="16" class="cell-icon" />
          <span>{{ card.title }}</span>
        </div>
        <div class="cell-value">
          {{ card.value }}<i v-if="card.unit">{{ card.unit }}</i>
        </div>
      </div>
    </div>

    <div class="kvs">
      <div class="kv">
        <span>当前电价</span>
        <b>{{ cost ? `${num(cost.currentPrice, 3)} 元/kWh` : '—' }}</b>
      </div>
      <div class="kv">
        <span>时段</span>
        <b>{{ cost?.currentPeriodDesc ?? '—' }}</b>
      </div>
      <div class="kv">
        <span>近 7 天电费</span>
        <b>{{ cost ? money(cost.last7Days.cost) : '—' }}</b>
      </div>
      <div class="kv">
        <span>增氧机</span>
        <b>{{ aeratorText }}</b>
      </div>
    </div>
  </div>
</template>

<style scoped>
.summary {
  display: flex;
  flex-direction: column;
  gap: 16px;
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
  color: var(--primary);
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

.cards {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
}

.cell {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border-radius: var(--radius-md);
  background: rgba(245, 251, 255, 0.75);
  border: 1px solid var(--glass-border);
}

.cell-head {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  color: var(--muted);
}

.cell-icon {
  color: var(--primary);
}

.cell-value {
  font-size: 20px;
  font-weight: 700;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
}

.cell-value i {
  margin-left: 3px;
  font-style: normal;
  font-size: 12px;
  font-weight: 500;
  color: var(--muted);
}

.kvs {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 14px;
  border-top: 1px solid var(--glass-border);
}

.kv {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 13.5px;
}

.kv span {
  color: var(--muted);
}

.kv b {
  font-weight: 600;
  color: var(--ink);
}

@media (max-width: 620px) {
  .cards {
    grid-template-columns: 1fr;
  }
}
</style>

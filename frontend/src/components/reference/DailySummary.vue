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

const cards = computed(() => {
  const value = today.value
  const daily = props.cost?.daily ?? []
  const recent = daily.slice(-7)
  const bars = (key: 'energyKwh' | 'cost' | 'runtimeMinutes') => {
    const values = recent.map((item) => item[key])
    const max = Math.max(...values, 1)
    return values.map((item) => Math.max(12, Math.round((item / max) * 100)))
  }

  return [
    {
      key: 'energy',
      tone: 'blue',
      icon: 'bolt',
      title: '今日用电',
      value: value ? num(value.energyKwh, 2) : '—',
      unit: 'kWh',
      bars: bars('energyKwh'),
    },
    {
      key: 'cost',
      tone: 'amber',
      icon: 'wallet',
      title: '今日电费',
      value: value ? money(value.cost) : '—',
      unit: '',
      bars: bars('cost'),
    },
    {
      key: 'runtime',
      tone: 'teal',
      icon: 'clock',
      title: '运行时长',
      value: value ? num(value.runtimeMinutes / 60, 1) : '—',
      unit: 'h',
      bars: bars('runtimeMinutes'),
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
      <div v-for="card in cards" :key="card.key" class="cell" :data-tone="card.tone">
        <div class="cell-head">
          <AssetIcon :name="card.icon" :size="16" class="cell-icon" />
          <span>{{ card.title }}</span>
        </div>
        <div class="cell-value">
          {{ card.value }}<i v-if="card.unit">{{ card.unit }}</i>
        </div>
        <div class="bars" aria-hidden="true">
          <i v-for="(height, index) in card.bars" :key="index" :style="{ height: `${height}%` }" />
        </div>
      </div>
    </div>

  </div>
</template>

<style scoped>
.summary {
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
  color: var(--primary);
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

.cards {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0;
}

.cell {
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
  padding: 2px 14px 0;
  border-right: 1px solid var(--glass-border);
}

.cell:first-child {
  padding-left: 0;
}

.cell:last-child {
  padding-right: 0;
  border-right: none;
}

.cell-head {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  color: var(--muted);
  white-space: nowrap;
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

.bars {
  display: flex;
  align-items: flex-end;
  gap: 3px;
  height: 34px;
  margin-top: auto;
}

.bars i {
  flex: 1;
  min-width: 3px;
  border-radius: 2px 2px 0 0;
  background: linear-gradient(180deg, rgba(22, 143, 219, 0.85), rgba(22, 143, 219, 0.3));
}

.cell[data-tone='amber'] .bars i {
  background: linear-gradient(180deg, rgba(232, 162, 58, 0.85), rgba(232, 162, 58, 0.28));
}

.cell[data-tone='teal'] .bars i {
  background: linear-gradient(180deg, rgba(32, 187, 170, 0.85), rgba(32, 187, 170, 0.28));
}

@media (max-width: 620px) {
  .cards {
    grid-template-columns: 1fr;
  }
}
</style>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { buildDoOption } from '@/utils/charts'
import type { Realtime } from '@/api/types'
import EChart from '@/components/base/EChart.vue'
import AssetIcon from '@/components/reference/AssetIcon.vue'

interface Props {
  liveData: Realtime
}

const props = defineProps<Props>()

const showPrediction = ref(true)

const chartOption = computed(() =>
  buildDoOption(props.liveData, { showPrediction: showPrediction.value }),
)

const safeRange = computed(() => {
  const { safetyFloor, onThreshold } = props.liveData.thresholds
  return { min: safetyFloor, max: onThreshold }
})
</script>

<template>
  <div class="trend glass-card">
    <header class="head">
      <div class="title">
        <AssetIcon name="chart" :size="20" class="title-icon" />
        <h3>溶氧变化趋势</h3>
        <span class="tag">{{ liveData.history.length }} 点</span>
      </div>

      <div class="actions">
        <div class="legend">
          <span><i class="dot history" />实测</span>
          <span v-if="showPrediction"><i class="dot prediction" />预测</span>
          <span><i class="dot band" />增氧时段</span>
        </div>
        <button
          type="button"
          class="toggle"
          :class="{ 'is-on': showPrediction }"
          @click="showPrediction = !showPrediction"
        >
          <AssetIcon name="chart" :size="14" />
          预测
        </button>
      </div>
    </header>

    <div class="body">
      <EChart :option="chartOption" height="330px" />
      <p v-if="liveData.predictionNote" class="note">{{ liveData.predictionNote }}</p>
    </div>

    <footer class="foot">
      <span class="foot-label">安全范围</span>
      <span class="foot-value">{{ safeRange.min.toFixed(1) }} – {{ safeRange.max.toFixed(1) }} mg/L</span>
    </footer>
  </div>
</template>

<style scoped>
.trend {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 22px 24px;
  min-width: 0;
}

.head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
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

.tag {
  padding: 2px 9px;
  border-radius: 999px;
  background: var(--sky-100);
  color: var(--ink-2);
  font-size: 12px;
  font-weight: 500;
}

.actions {
  display: flex;
  align-items: center;
  gap: 14px;
}

.legend {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 13px;
  color: var(--ink-2);
}

.legend span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.dot {
  width: 9px;
  height: 9px;
  border-radius: 3px;
  display: inline-block;
}

.dot.history {
  background: var(--chart-history);
}

.dot.prediction {
  background: var(--chart-prediction);
}

.dot.band {
  background: var(--aerator-band);
  border: 1px solid var(--border-strong);
}

.toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-strong);
  background: rgba(255, 255, 255, 0.6);
  color: var(--ink-2);
  font-family: inherit;
  font-size: 13.5px;
  cursor: pointer;
  transition: all var(--transition-fast);
}

.toggle:hover {
  border-color: var(--primary);
  color: var(--primary-strong);
}

.toggle.is-on {
  background: var(--primary-soft);
  border-color: var(--primary);
  color: var(--primary-strong);
  font-weight: 600;
}

.body {
  min-width: 0;
}

.note {
  margin: 4px 0 0;
  font-size: 12.5px;
  color: var(--muted);
}

.foot {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-top: 12px;
  border-top: 1px solid var(--glass-border);
}

.foot-label {
  font-size: 13px;
  color: var(--muted);
}

.foot-value {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--ink);
  font-family: var(--font-mono);
}
</style>

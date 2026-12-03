<script setup lang="ts">
import { computed, ref } from 'vue'
import { buildDoOption } from '@/utils/charts'
import type { Realtime } from '@/api/types'
import EChart from '@/components/base/EChart.vue'

interface Props {
  liveData?: Realtime
}

const props = defineProps<Props>()

const showPrediction = ref(true)
const timeRange = ref<'24h' | '7d' | '30d'>('24h')

const chartOption = computed(() =>
  props.liveData ? buildDoOption(props.liveData, { showPrediction: showPrediction.value }) : getEmptyOption()
)

function getEmptyOption() {
  return {
    backgroundColor: 'transparent',
    grid: {
      left: 60,
      right: 40,
      top: 40,
      bottom: 40,
    },
    xAxis: {
      type: 'category',
      data: [],
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: 'var(--chart-axis)' },
    },
    yAxis: {
      type: 'value',
      min: 0,
      max: 10,
      axisLine: { show: false },
      axisTick: { show: false },
      splitLine: { lineStyle: { color: 'var(--chart-grid)' } },
      axisLabel: { color: 'var(--chart-axis)' },
    },
    series: []
  }
}

const safeRange = computed(() => {
  if (!props.liveData) return { min: 2.0, max: 8.0 }
  const { safetyFloor } = props.liveData.thresholds
  const onThreshold = props.liveData.thresholds.onThreshold
  return { min: safetyFloor, max: onThreshold * 1.2 }
})
</script>

<template>
  <div class="trend-chart-card glass-card">
    <div class="chart-header">
      <div class="chart-title">
        <img src="/assets/icons/chart.svg" alt="图表" class="title-icon" width="20" height="20" />
        <h3>溶氧变化趋势</h3>
      </div>

      <div class="chart-controls">
        <!-- 时间范围切换 -->
        <div class="time-range-switch">
          <button
            v-for="range in ['24h', '7d', '30d'] as const"
            :key="range"
            class="range-btn"
            :class="{ 'is-active': timeRange === range }"
            @click="timeRange = range"
          >
            {{ range === '24h' ? '24小时' : range === '7d' ? '7天' : '30天' }}
          </button>
        </div>

        <!-- 预测开关 -->
        <button
          class="prediction-toggle"
          :class="{ 'is-on': showPrediction }"
          @click="showPrediction = !showPrediction"
        >
          <span class="toggle-icon">{{ showPrediction ? '◼' : '◻' }}</span>
          <span>预测</span>
        </button>
      </div>
    </div>

    <div class="chart-container">
      <EChart :option="chartOption" height="340px" />
    </div>

    <div class="chart-footer">
      <div class="legend">
        <div class="legend-item">
          <span class="legend-color" style="background: var(--chart-history)" />
          <span class="legend-label">实际值</span>
        </div>
        <div v-if="showPrediction" class="legend-item">
          <span class="legend-color" style="background: var(--chart-prediction); border: 1px solid var(--chart-prediction)" />
          <span class="legend-label">预测值</span>
        </div>
        <div class="legend-item">
          <span class="legend-color" style="background: var(--chart-off); opacity: 0.2" />
          <span class="legend-label">安全范围</span>
        </div>
      </div>

      <div class="range-info">
        <span class="range-label">安全范围:</span>
        <span class="range-value">{{ safeRange.min.toFixed(1) }} - {{ safeRange.max.toFixed(1) }} mg/L</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.trend-chart-card {
  display: flex;
  flex-direction: column;
  height: 100%;
  border-radius: var(--radius);
  padding: 24px;
  backdrop-filter: blur(14px) saturate(125%);
}

.chart-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
  flex-shrink: 0;
}

.chart-title {
  display: flex;
  align-items: center;
  gap: 10px;
}

.title-icon {
  color: var(--primary);
}

.chart-title h3 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--ink);
}

.chart-controls {
  display: flex;
  align-items: center;
  gap: 16px;
}

.time-range-switch {
  display: flex;
  gap: 4px;
  padding: 4px;
  background: var(--sky-50);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
}

.range-btn {
  padding: 6px 12px;
  border-radius: 8px;
  border: none;
  background: transparent;
  color: var(--ink-2);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background var(--transition-fast), color var(--transition-fast);
}

.range-btn:hover {
  background: var(--sky-100);
  color: var(--ink);
}

.range-btn.is-active {
  background: var(--glass-strong);
  color: var(--primary-strong);
  font-weight: 600;
  box-shadow: var(--shadow-sm);
}

.prediction-toggle {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--glass);
  color: var(--ink-2);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background var(--transition-fast), border-color var(--transition-fast);
}

.prediction-toggle:hover {
  background: var(--glass-strong);
  color: var(--ink);
}

.prediction-toggle.is-on {
  background: var(--primary-soft);
  border-color: rgba(22, 143, 219, 0.3);
  color: var(--primary-strong);
}

.toggle-icon {
  font-size: 12px;
  opacity: 0.8;
}

.chart-container {
  flex: 1;
  min-height: 0;
}

.chart-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid var(--border);
  flex-shrink: 0;
}

.legend {
  display: flex;
  align-items: center;
  gap: 16px;
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 6px;
}

.legend-color {
  width: 12px;
  height: 12px;
  border-radius: 3px;
  flex-shrink: 0;
}

.legend-label {
  font-size: 13px;
  color: var(--muted);
}

.range-info {
  display: flex;
  align-items: center;
  gap: 8px;
}

.range-label {
  font-size: 13px;
  color: var(--muted);
}

.range-value {
  font-size: 14px;
  font-weight: 600;
  color: var(--ink);
  font-family: var(--font-mono);
}

/* 响应式 */
@media (max-width: 1400px) {
  .trend-chart-card {
    padding: 20px;
  }

  .chart-header {
    flex-direction: column;
    align-items: flex-start;
    gap: 16px;
  }

  .chart-controls {
    width: 100%;
    justify-content: space-between;
  }
}

@media (max-width: 768px) {
  .trend-chart-card {
    padding: 16px;
  }

  .chart-footer {
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
  }

  .range-info {
    align-self: flex-end;
  }
}
</style>

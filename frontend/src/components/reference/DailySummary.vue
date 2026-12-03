<script setup lang="ts">
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'

const router = useRouter()

interface MetricItem {
  id: number
  icon: string
  title: string
  value: string
  trend: 'up' | 'down' | 'stable'
  change: string
  unit?: string
}

const metrics = ref<MetricItem[]>([
  {
    id: 1,
    icon: 'bolt',
    title: '用电量',
    value: '44.97',
    trend: 'down',
    change: '12%',
    unit: 'kWh'
  },
  {
    id: 2,
    icon: 'sprout',
    title: '饲料投喂',
    value: '120',
    trend: 'up',
    change: '6%',
    unit: 'kg'
  },
  {
    id: 3,
    icon: 'fish',
    title: '出塘产量',
    value: '320',
    trend: 'up',
    change: '8%',
    unit: 'kg'
  }
])

function getTrendColor(trend: MetricItem['trend']) {
  switch (trend) {
    case 'up': return 'var(--success)'
    case 'down': return 'var(--danger)'
    case 'stable': return 'var(--muted)'
    default: return 'var(--muted)'
  }
}

function getTrendIcon(trend: MetricItem['trend']) {
  switch (trend) {
    case 'up': return '↗'
    case 'down': return '↘'
    case 'stable': return '→'
    default: return '→'
  }
}

function viewDetailedReport() {
  router.push('/analysis')
}

// 生成简单的柱状图数据
function generateBarData(value: string, maxValue: number = 500) {
  const numValue = parseFloat(value)
  const percentage = Math.min((numValue / maxValue) * 100, 100)

  return {
    height: `${percentage}%`,
    opacity: 0.5 + (percentage / 100) * 0.5
  }
}
</script>

<template>
  <div class="summary-card glass-card">
    <div class="summary-header">
      <div class="summary-title">
        <img src="/assets/icons/chart.svg" alt="概览" class="title-icon" width="20" height="20" />
        <h3>今日数据概览</h3>
      </div>

      <button class="view-details-btn" @click="viewDetailedReport">
        更多 >
      </button>
    </div>

    <div class="summary-body">
      <div class="metrics-grid">
        <div v-for="metric in metrics" :key="metric.id" class="metric-item">
          <div class="metric-header">
            <div class="metric-icon-wrapper">
              <img :src="`/assets/icons/${metric.icon}.svg`" :alt="metric.title" width="20" height="20" />
            </div>
            <span class="metric-title">{{ metric.title }}</span>
          </div>

          <div class="metric-value-row">
            <div class="metric-value-display">
              <span class="value-number">{{ metric.value }}</span>
              <span v-if="metric.unit" class="value-unit">{{ metric.unit }}</span>
            </div>

            <div class="metric-trend" :style="{ color: getTrendColor(metric.trend) }">
              <span class="trend-icon">{{ getTrendIcon(metric.trend) }}</span>
              <span class="trend-change">{{ metric.change }}</span>
            </div>
          </div>

          <!-- 迷你柱状图 -->
          <div class="mini-bar-chart">
            <div
              v-for="i in 5"
              :key="i"
              class="bar"
              :style="{
                height: generateBarData(metric.value, i * 100).height,
                opacity: generateBarData(metric.value, i * 100).opacity
              }"
            />
          </div>
        </div>
      </div>
    </div>

    <div class="summary-footer">
      <div class="total-stats">
        <div class="total-label">今日总计</div>
        <div class="total-value">485.97 kWh</div>
      </div>

      <div class="average-stats">
        <div class="average-item">
          <div class="average-label">平均能耗</div>
          <div class="average-value">15.8 kWh/h</div>
        </div>
        <div class="average-item">
          <div class="average-label">峰值时间</div>
          <div class="average-value">14:30-16:00</div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.summary-card {
  display: flex;
  flex-direction: column;
  height: 100%;
  border-radius: var(--radius);
  padding: 24px;
  backdrop-filter: blur(14px) saturate(125%);
}

.summary-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 24px;
}

.summary-title {
  display: flex;
  align-items: center;
  gap: 10px;
}

.title-icon {
  color: var(--primary);
}

.summary-title h3 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--ink);
}

.view-details-btn {
  padding: 6px 0;
  border: none;
  background: transparent;
  color: var(--primary-strong);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: color var(--transition-fast);
}

.view-details-btn:hover {
  color: var(--primary);
}

.summary-body {
  flex: 1;
}

.metrics-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
  margin-bottom: 24px;
}

.metric-item {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  background: var(--glass);
  border: 1px solid var(--glass-border);
  border-radius: var(--radius);
  transition: background var(--transition-fast), border-color var(--transition-fast);
}

.metric-item:hover {
  background: var(--glass-strong);
  border-color: var(--primary-soft);
}

.metric-header {
  display: flex;
  align-items: center;
  gap: 8px;
}

.metric-icon-wrapper {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  background: linear-gradient(135deg, var(--sky-50), var(--sky-100));
  display: grid;
  place-items: center;
  flex-shrink: 0;
}

.metric-title {
  font-size: 14px;
  color: var(--ink);
  font-weight: 500;
}

.metric-value-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.metric-value-display {
  display: flex;
  align-items: baseline;
  gap: 4px;
}

.value-number {
  font-size: 24px;
  font-weight: 700;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
  line-height: 1;
}

.value-unit {
  font-size: 14px;
  color: var(--muted);
  font-weight: 500;
}

.metric-trend {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 14px;
  font-weight: 600;
}

.trend-icon {
  font-size: 16px;
}

.trend-change {
  font-variant-numeric: tabular-nums;
}

.mini-bar-chart {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  height: 40px;
  padding: 0 4px;
  background: var(--sky-50);
  border-radius: var(--radius-sm);
}

.bar {
  width: 8px;
  min-height: 4px;
  background: linear-gradient(to top, var(--primary), var(--cyan));
  border-radius: 4px 4px 0 0;
  transition: height var(--transition-fast);
}

.bar:nth-child(1) { animation: pulse 2s ease-in-out infinite; }
.bar:nth-child(2) { animation: pulse 2s ease-in-out 0.2s infinite; }
.bar:nth-child(3) { animation: pulse 2s ease-in-out 0.4s infinite; }
.bar:nth-child(4) { animation: pulse 2s ease-in-out 0.6s infinite; }
.bar:nth-child(5) { animation: pulse 2s ease-in-out 0.8s infinite; }

@keyframes pulse {
  0%, 100% { opacity: 0.5; }
  50% { opacity: 0.8; }
}

.summary-footer {
  padding-top: 20px;
  border-top: 1px solid var(--border);
}

.total-stats {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
  padding: 12px 16px;
  background: var(--sky-50);
  border-radius: var(--radius);
}

.total-label {
  font-size: 14px;
  color: var(--muted);
}

.total-value {
  font-size: 20px;
  font-weight: 700;
  color: var(--ink);
  font-family: var(--font-mono);
}

.average-stats {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}

.average-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px;
  background: var(--sky-50);
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
}

.average-label {
  font-size: 13px;
  color: var(--muted);
}

.average-value {
  font-size: 15px;
  font-weight: 600;
  color: var(--ink);
  font-family: var(--font-mono);
}

@media (max-width: 1200px) {
  .metrics-grid {
    grid-template-columns: 1fr;
  }

  .average-stats {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 768px) {
  .summary-card {
    padding: 20px;
  }
}
</style>

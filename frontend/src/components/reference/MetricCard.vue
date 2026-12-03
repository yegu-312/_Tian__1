<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  title: string
  value: string | number
  unit?: string
  icon?: string
  status?: 'good' | 'warning' | 'danger' | 'info'
  trend?: 'up' | 'down' | 'stable'
  hint?: string
}

const props = withDefaults(defineProps<Props>(), {
  unit: '',
  icon: 'droplet',
  status: 'info',
  trend: 'stable',
  hint: '',
})

const statusText = computed(() => {
  switch (props.status) {
    case 'good': return '正常'
    case 'warning': return '注意'
    case 'danger': return '异常'
    case 'info': return '监测中'
    default: return '监测中'
  }
})

const statusColor = computed(() => {
  switch (props.status) {
    case 'good': return 'var(--success)'
    case 'warning': return 'var(--warning)'
    case 'danger': return 'var(--danger)'
    case 'info': return 'var(--info)'
    default: return 'var(--muted)'
  }
})

const statusBg = computed(() => {
  switch (props.status) {
    case 'good': return 'rgba(23, 167, 122, 0.12)'
    case 'warning': return 'rgba(232, 162, 58, 0.12)'
    case 'danger': return 'rgba(230, 94, 99, 0.12)'
    case 'info': return 'rgba(39, 143, 225, 0.12)'
    default: return 'var(--muted-soft)'
  }
})

const trendIcon = computed(() => {
  switch (props.trend) {
    case 'up': return '↗'
    case 'down': return '↘'
    default: return '→'
  }
})

// 生成波形图的 SVG 路径
const wavePath = computed(() => {
  // 根据指标类型生成不同的波形
  if (props.icon.includes('fish') || props.title.includes('溶解氧')) {
    return 'M 0,24 C 12,16 36,28 48,20 S 72,32 84,24 S 96,36 120,28'
  } else if (props.icon.includes('thermometer')) {
    return 'M 0,28 C 18,20 32,36 48,28 S 60,40 84,32 S 96,44 120,36'
  } else if (props.icon.includes('flask')) {
    return 'M 0,32 C 12,28 30,36 48,32 S 66,40 84,36 S 96,44 120,40'
  } else {
    return 'M 0,20 C 15,12 35,24 48,16 S 68,28 84,20 S 96,32 120,24'
  }
})
</script>

<template>
  <article class="metric-card" :data-status="status">
    <header class="card-header">
      <div class="icon-wrapper">
        <img :src="`/assets/icons/${icon}.svg`" :alt="title" class="icon-img" width="24" height="24" />
      </div>
      <span class="title">{{ title }}</span>
      <span class="status-pill" :style="{ background: statusBg, color: statusColor }">
        {{ statusText }}
      </span>
    </header>

    <div class="card-body">
      <div class="value-row">
        <div class="value-display">
          <span class="number">{{ value }}</span>
          <span v-if="unit" class="unit">{{ unit }}</span>
          <span v-if="trend !== 'stable'" class="trend" :data-trend="trend">
            {{ trendIcon }}
          </span>
        </div>

        <svg class="wave-chart" viewBox="0 0 120 48" width="120" height="48" aria-hidden="true">
          <defs>
            <linearGradient id="wave-gradient" x1="0" y1="0" x2="120" y2="0">
              <stop offset="0%" :stop-color="statusColor" stop-opacity="0.3" />
              <stop offset="50%" :stop-color="statusColor" stop-opacity="0.7" />
              <stop offset="100%" :stop-color="statusColor" stop-opacity="0.3" />
            </linearGradient>
          </defs>
          <path
            :d="wavePath"
            fill="none"
            :stroke="statusColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            opacity="0.8"
          />
          <path
            :d="wavePath"
            fill="url(#wave-gradient)"
            stroke="none"
            opacity="0.15"
          />
        </svg>
      </div>

      <footer v-if="hint" class="card-footer">
        <span class="hint">{{ hint }}</span>
      </footer>
    </div>
  </article>
</template>

<style scoped>
.metric-card {
  background: var(--glass);
  border: 1px solid var(--glass-border);
  border-radius: var(--radius);
  padding: 20px;
  backdrop-filter: blur(14px) saturate(125%);
  transition: transform var(--transition-fast), box-shadow var(--transition-fast);
  position: relative;
  overflow: hidden;
}

.metric-card:hover {
  transform: translateY(-4px);
  box-shadow: var(--shadow-lg);
}

.metric-card::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(
    135deg,
    rgba(255, 255, 255, 0.4) 0%,
    rgba(255, 255, 255, 0.1) 100%
  );
  border-radius: inherit;
  z-index: 0;
  pointer-events: none;
}

.card-header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
  position: relative;
  z-index: 1;
}

.icon-wrapper {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: linear-gradient(135deg, var(--sky-50), var(--sky-100));
  display: grid;
  place-items: center;
  flex-shrink: 0;
}

.icon-img {
  width: 20px;
  height: 20px;
  color: var(--primary);
}

.title {
  flex: 1;
  font-size: 16px;
  font-weight: 600;
  color: var(--ink);
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.status-pill {
  padding: 4px 12px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  text-align: center;
  white-space: nowrap;
  flex-shrink: 0;
  backdrop-filter: blur(8px);
}

.card-body {
  position: relative;
  z-index: 1;
}

.value-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 12px;
}

.value-display {
  display: flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
}

.number {
  font-size: 32px;
  font-weight: 700;
  color: var(--ink);
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
}

.unit {
  font-size: 14px;
  color: var(--muted);
  font-weight: 500;
}

.trend {
  font-size: 18px;
  font-weight: 700;
  margin-left: 2px;
}

.trend[data-trend="up"] {
  color: var(--success);
}

.trend[data-trend="down"] {
  color: var(--danger);
}

.trend[data-trend="stable"] {
  color: var(--muted);
}

.wave-chart {
  flex-shrink: 0;
  opacity: 0.9;
}

.wave-chart:hover {
  opacity: 1;
}

.card-footer {
  margin-top: 8px;
}

.hint {
  font-size: 13px;
  color: var(--muted);
  line-height: 1.4;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* 状态特定的颜色 */
.metric-card[data-status="good"] .icon-wrapper {
  background: linear-gradient(135deg, rgba(23, 167, 122, 0.15), rgba(23, 167, 122, 0.05));
}

.metric-card[data-status="good"] .icon-img {
  color: var(--success);
}

.metric-card[data-status="warning"] .icon-wrapper {
  background: linear-gradient(135deg, rgba(232, 162, 58, 0.15), rgba(232, 162, 58, 0.05));
}

.metric-card[data-status="warning"] .icon-img {
  color: var(--warning);
}

.metric-card[data-status="danger"] .icon-wrapper {
  background: linear-gradient(135deg, rgba(230, 94, 99, 0.15), rgba(230, 94, 99, 0.05));
}

.metric-card[data-status="danger"] .icon-img {
  color: var(--danger);
}

.metric-card[data-status="info"] .icon-wrapper {
  background: linear-gradient(135deg, rgba(39, 143, 225, 0.15), rgba(39, 143, 225, 0.05));
}

.metric-card[data-status="info"] .icon-img {
  color: var(--info);
}

/* 响应式 */
@media (max-width: 1400px) {
  .number {
    font-size: 28px;
  }

  .value-row {
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
  }

  .wave-chart {
    align-self: flex-end;
  }
}

@media (max-width: 768px) {
  .metric-card {
    padding: 16px;
  }

  .number {
    font-size: 26px;
  }

  .icon-wrapper {
    width: 36px;
    height: 36px;
  }

  .wave-chart {
    width: 80px;
    height: 40px;
  }
}
</style>

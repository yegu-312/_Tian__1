<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  title: string
  value: string | number
  unit?: string
  icon?: string
  status?: 'good' | 'warning' | 'danger' | 'info'
  trend?: 'up' | 'down' | 'stable'
  loading?: boolean
  glow?: boolean
  compact?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  unit: '',
  icon: '',
  status: 'info',
  trend: 'stable',
  loading: false,
  glow: true,
  compact: false
})

const statusIcon = computed(() => {
  const icons = {
    good: '✓',
    warning: '⚠',
    danger: '✕',
    info: 'ⓘ'
  }
  return props.icon || icons[props.status]
})

const trendIcon = computed(() => {
  const icons = {
    up: '↗',
    down: '↘',
    stable: '→'
  }
  return icons[props.trend]
})

const trendColor = computed(() => {
  const colors = {
    up: 'var(--tech-success)',
    down: 'var(--tech-error)',
    stable: 'var(--tech-text-tertiary)'
  }
  return colors[props.trend]
})

const cardClasses = computed(() => ({
  'tech-data-card': true,
  'glow': props.glow,
  'compact': props.compact,
  [`status-${props.status}`]: true
}))
</script>

<template>
  <div :class="cardClasses" :data-status="status">
    <div class="card-glow"></div>

    <div class="card-header">
      <div class="status-indicator" :data-status="status"></div>
      <div class="card-title">{{ title }}</div>
      <div class="card-icon">{{ statusIcon }}</div>
    </div>

    <div class="card-body">
      <div class="value-display">
        <span class="value" v-if="!loading">{{ value }}</span>
        <div class="skeleton" v-else></div>
        <span class="unit" v-if="unit && !loading">{{ unit }}</span>
      </div>

      <div class="trend-indicator" v-if="trend !== 'stable' && !loading">
        <span class="trend-icon" :style="{ color: trendColor }">{{ trendIcon }}</span>
      </div>
    </div>

    <div class="card-footer" v-if="$slots.footer">
      <slot name="footer"></slot>
    </div>

    <!-- 粒子效果 -->
    <div class="particles" v-if="glow">
      <div class="particle" v-for="i in 5" :key="i"></div>
    </div>
  </div>
</template>

<style scoped>
.tech-data-card {
  position: relative;
  background: var(--tech-bg-card);
  border: var(--tech-border-primary);
  border-radius: var(--tech-radius-lg);
  padding: var(--tech-space-lg);
  transition: all var(--tech-transition-normal);
  overflow: hidden;
}

.tech-data-card.glow {
  box-shadow: var(--tech-status-glow, var(--tech-glow-info));
}

.tech-data-card.compact {
  padding: var(--tech-space-md);
}

.tech-data-card:hover {
  border-color: rgba(255, 255, 255, 0.2);
  transform: translateY(-2px);
  box-shadow: var(--tech-shadow-lg);
}

.tech-data-card[data-status="good"] {
  --card-glow-color: var(--tech-data-good);
}

.tech-data-card[data-status="warning"] {
  --card-glow-color: var(--tech-data-warning);
}

.tech-data-card[data-status="danger"] {
  --card-glow-color: var(--tech-data-danger);
}

.tech-data-card[data-status="info"] {
  --card-glow-color: var(--tech-data-info);
}

.card-glow {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(90deg,
    transparent,
    var(--card-glow-color, var(--tech-primary)),
    transparent);
  opacity: 0.8;
}

.card-header {
  display: flex;
  align-items: center;
  gap: var(--tech-space-sm);
  margin-bottom: var(--tech-space-md);
}

.status-indicator {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--card-glow-color, var(--tech-primary));
  box-shadow: 0 0 8px currentColor;
}

.card-title {
  font-size: 14px;
  font-weight: 500;
  color: var(--tech-text-secondary);
  flex: 1;
}

.card-icon {
  font-size: 18px;
  color: var(--card-glow-color, var(--tech-primary));
}

.card-body {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: var(--tech-space-md);
}

.value-display {
  display: flex;
  align-items: baseline;
  gap: var(--tech-space-xs);
}

.value {
  font-size: 32px;
  font-weight: 600;
  color: var(--tech-text-primary);
  line-height: 1;
}

.unit {
  font-size: 14px;
  color: var(--tech-text-tertiary);
}

.skeleton {
  width: 80px;
  height: 32px;
  background: linear-gradient(90deg,
    rgba(255, 255, 255, 0.1),
    rgba(255, 255, 255, 0.2),
    rgba(255, 255, 255, 0.1));
  background-size: 200% 100%;
  animation: shimmer 1.5s infinite;
  border-radius: var(--tech-radius-sm);
}

.trend-indicator {
  display: flex;
  align-items: center;
}

.trend-icon {
  font-size: 20px;
  font-weight: bold;
  animation: float 2s ease-in-out infinite;
}

.card-footer {
  margin-top: var(--tech-space-md);
  padding-top: var(--tech-space-md);
  border-top: var(--tech-border-secondary);
}

/* 粒子效果 */
.particles {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  pointer-events: none;
  overflow: hidden;
}

.particle {
  position: absolute;
  width: 2px;
  height: 2px;
  background: var(--card-glow-color, var(--tech-primary));
  border-radius: 50%;
  animation: particle-float 4s infinite;
  opacity: 0;
}

.particle:nth-child(1) {
  top: 20%; left: 10%; animation-delay: 0s;
  box-shadow: 0 0 8px var(--card-glow-color, var(--tech-primary));
}
.particle:nth-child(2) {
  top: 60%; left: 30%; animation-delay: 0.5s;
  box-shadow: 0 0 6px var(--card-glow-color, var(--tech-primary));
}
.particle:nth-child(3) {
  top: 40%; left: 70%; animation-delay: 1s;
  box-shadow: 0 0 10px var(--card-glow-color, var(--tech-primary));
}
.particle:nth-child(4) {
  top: 80%; left: 50%; animation-delay: 1.5s;
  box-shadow: 0 0 8px var(--card-glow-color, var(--tech-primary));
}
.particle:nth-child(5) {
  top: 30%; left: 90%; animation-delay: 2s;
  box-shadow: 0 0 6px var(--card-glow-color, var(--tech-primary));
}

/* 动画 */
@keyframes shimmer {
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
}

@keyframes float {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-4px); }
}

@keyframes particle-float {
  0% {
    transform: translateY(0) translateX(0);
    opacity: 0;
  }
  20% {
    opacity: 0.8;
  }
  100% {
    transform: translateY(-20px) translateX(10px);
    opacity: 0;
  }
}

/* 响应式 */
@media (max-width: 768px) {
  .value {
    font-size: 24px;
  }

  .tech-data-card {
    padding: var(--tech-space-md);
  }
}

@media (max-width: 480px) {
  .value {
    font-size: 20px;
  }

  .card-body {
    flex-direction: column;
    align-items: flex-start;
    gap: var(--tech-space-sm);
  }

  .trend-indicator {
    align-self: flex-start;
  }
}
</style>
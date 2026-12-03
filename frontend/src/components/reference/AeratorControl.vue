<script setup lang="ts">
import { computed } from 'vue'
import type { Realtime } from '@/api/types'
import AssetIcon from '@/components/reference/AssetIcon.vue'

interface Props {
  live?: Realtime | null
  pondName?: string
}

const props = withDefaults(defineProps<Props>(), {
  live: null,
  pondName: '',
})

const emit = defineEmits<{
  settings: []
}>()

const running = computed(() => props.live?.aeratorOn ?? false)
const speed = computed(() => props.live?.speed ?? 1)
const thresholds = computed(
  () => props.live?.thresholds ?? { safetyFloor: 2.5, onThreshold: 4, offThreshold: 6 },
)
</script>

<template>
  <div class="aerator glass-card">
    <header class="head">
      <div class="title">
        <AssetIcon name="fan" :size="20" class="title-icon" />
        <h3>智能增氧控制</h3>
      </div>
      <span class="state" :class="running ? 'is-on' : 'is-off'">
        <i class="dot" />{{ running ? '运行中' : '已停机' }}
      </span>
    </header>

    <div class="stage">
      <div class="fan">
        <svg viewBox="0 0 120 120" :class="{ spinning: running }" aria-hidden="true">
          <circle cx="60" cy="60" r="56" class="ring-outer" />
          <circle cx="60" cy="60" r="46" class="ring-inner" />
          <g class="blades">
            <path d="M60 18c14 6 20 18 16 30-10 4-20-2-24-12Z" />
            <path d="M102 60c-6 14-18 20-30 16-4-10 2-20 12-24Z" />
            <path d="M60 102c-14-6-20-18-16-30 10-4 20 2 24 12Z" />
            <path d="M18 60c6-14 18-20 30-16 4 10-2 20-12 24Z" />
          </g>
          <circle cx="60" cy="60" r="10" class="hub" />
        </svg>
      </div>

      <div class="stage-text">
        <div class="pond">{{ pondName || '当前鱼塘' }} · 叶轮增氧机</div>
        <div class="state-lg" :class="running ? 'is-on' : 'is-off'">
          {{ running ? '运行中' : '已停机' }}
        </div>
        <div class="speed-line">当前 {{ speed }} 档</div>
      </div>
    </div>

    <div class="thresholds">
      <div class="cell">
        <span class="label">开机阈值</span>
        <b class="value">{{ thresholds.onThreshold.toFixed(1) }} <i>mg/L</i></b>
      </div>
      <div class="cell">
        <span class="label">停机阈值</span>
        <b class="value">{{ thresholds.offThreshold.toFixed(1) }} <i>mg/L</i></b>
      </div>
      <div class="cell">
        <span class="label">安全底线</span>
        <b class="value">{{ thresholds.safetyFloor.toFixed(1) }} <i>mg/L</i></b>
      </div>
    </div>

    <button type="button" class="settings-btn" @click="emit('settings')">
      <AssetIcon name="settings" :size="16" />
      设备设置
    </button>
  </div>
</template>

<style scoped>
.aerator {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px 18px;
}

.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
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

.state {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
}

.state .dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
}

.state.is-on {
  color: var(--success);
  background: var(--success-soft);
}

.state.is-off {
  color: var(--muted);
  background: var(--muted-soft);
}

.stage {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px;
  border-radius: var(--radius);
  background: linear-gradient(135deg, rgba(213, 236, 249, 0.55), rgba(234, 246, 253, 0.35));
}

.fan svg {
  width: 68px;
  height: 68px;
  color: var(--primary);
  transition: opacity var(--transition-fast);
}

.fan svg.spinning .blades {
  animation: spin 2.4s linear infinite;
  transform-origin: 60px 60px;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.ring-outer {
  fill: none;
  stroke: rgba(22, 143, 219, 0.18);
  stroke-width: 2;
}

.ring-inner {
  fill: none;
  stroke: rgba(22, 143, 219, 0.35);
  stroke-width: 2.5;
}

.blades path {
  fill: currentColor;
  opacity: 0.24;
}

.hub {
  fill: #fff;
  stroke: currentColor;
  stroke-width: 2.5;
}

.stage-text {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.pond {
  font-size: 12.5px;
  color: var(--ink-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.state-lg {
  font-size: 20px;
  font-weight: 700;
  line-height: 1.2;
}

.state-lg.is-on {
  color: var(--success);
}

.state-lg.is-off {
  color: var(--muted);
}

.speed-line {
  font-size: 13px;
  color: var(--muted);
}

.thresholds {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
}

.cell {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 8px;
  border-radius: var(--radius-md);
  background: var(--sky-50);
  border: 1px solid var(--glass-border);
}

.label {
  font-size: 11.5px;
  color: var(--muted);
}

.value {
  font-size: 14px;
  font-weight: 600;
  color: var(--ink);
  font-family: var(--font-mono);
}

.value i {
  font-style: normal;
  font-size: 12px;
  color: var(--muted);
  font-family: var(--font-sans);
}

.settings-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 38px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-md);
  background: rgba(255, 255, 255, 0.68);
  color: var(--primary-strong);
  font-family: inherit;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  transition: all var(--transition-fast);
}

.settings-btn:hover {
  background: var(--sky-50);
  border-color: var(--primary);
}

@media (max-width: 620px) {
  .thresholds {
    grid-template-columns: 1fr;
  }
}
</style>

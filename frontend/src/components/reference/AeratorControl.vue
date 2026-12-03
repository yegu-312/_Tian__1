<script setup lang="ts">
import { computed } from 'vue'
import type { Realtime } from '@/api/types'
import AssetIcon from '@/components/reference/AssetIcon.vue'

interface Props {
  live?: Realtime | null
  pondName?: string
  busy?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  live: null,
  pondName: '',
  busy: false,
})

const emit = defineEmits<{
  toggle: []
  speed: [value: number]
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

    <button
      type="button"
      class="primary-btn"
      :class="{ 'is-stop': running }"
      :disabled="busy || !live"
      @click="emit('toggle')"
    >
      <AssetIcon :name="running ? 'pause' : 'play'" :size="16" />
      {{ running ? '手动停机' : '手动增氧' }}
    </button>

    <div class="speeds">
      <span class="label">增氧档位</span>
      <div class="speed-btns">
        <button
          v-for="level in [1, 2, 3, 4]"
          :key="level"
          type="button"
          :class="{ 'is-active': speed === level }"
          @click="emit('speed', level)"
        >
          {{ level }} 档
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.aerator {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 22px 24px;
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
  font-size: 18px;
  font-weight: 600;
  color: var(--ink);
}

.state {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 12px;
  border-radius: 999px;
  font-size: 13px;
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
  gap: 18px;
  padding: 18px;
  border-radius: var(--radius);
  background: linear-gradient(135deg, rgba(213, 236, 249, 0.55), rgba(234, 246, 253, 0.35));
}

.fan svg {
  width: 92px;
  height: 92px;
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
  font-size: 14px;
  color: var(--ink-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.state-lg {
  font-size: 24px;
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
  gap: 4px;
  padding: 12px;
  border-radius: var(--radius-md);
  background: var(--sky-50);
  border: 1px solid var(--glass-border);
}

.label {
  font-size: 12.5px;
  color: var(--muted);
}

.value {
  font-size: 16px;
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

.primary-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 46px;
  border: none;
  border-radius: var(--radius-md);
  background: linear-gradient(135deg, var(--primary), var(--cyan));
  color: #fff;
  font-family: inherit;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  transition: filter var(--transition-fast), opacity var(--transition-fast);
}

.primary-btn:hover:not(:disabled) {
  filter: brightness(1.06);
}

.primary-btn.is-stop {
  background: linear-gradient(135deg, #f08b8f, var(--danger));
}

.primary-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.speeds {
  display: flex;
  align-items: center;
  gap: 12px;
}

.speed-btns {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  flex: 1;
}

.speed-btns button {
  height: 36px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-strong);
  background: rgba(255, 255, 255, 0.6);
  color: var(--ink-2);
  font-family: inherit;
  font-size: 14px;
  cursor: pointer;
  transition: all var(--transition-fast);
}

.speed-btns button:hover {
  border-color: var(--primary);
  color: var(--primary-strong);
}

.speed-btns button.is-active {
  background: var(--primary-soft);
  border-color: var(--primary);
  color: var(--primary-strong);
  font-weight: 600;
}

@media (max-width: 620px) {
  .thresholds {
    grid-template-columns: 1fr;
  }

  .speeds {
    flex-direction: column;
    align-items: flex-start;
  }

  .speed-btns {
    width: 100%;
  }
}
</style>

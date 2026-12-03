<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Realtime } from '@/api/types'

interface Props {
  liveData?: Realtime
  pondName?: string
}

const props = defineProps<Props>()

const runtime = ref(46) // 运行分钟数
const isRunning = computed(() => props.liveData?.aeratorOn ?? false)
const speed = computed(() => props.liveData?.speed ?? 2)

const thresholds = computed(() => {
  if (!props.liveData) return {
    on: 4.0,
    off: 6.0,
    safety: 2.5
  }
  return {
    on: props.liveData.thresholds.onThreshold,
    off: props.liveData.thresholds.offThreshold,
    safety: props.liveData.thresholds.safetyFloor
  }
})

const statusText = computed(() => isRunning.value ? '运行中' : '待机')
const statusColor = computed(() => isRunning.value ? 'var(--success)' : 'var(--muted)')

const runtimeText = computed(() => {
  const hours = Math.floor(runtime.value / 60)
  const minutes = runtime.value % 60
  if (hours > 0) {
    return `${hours}小时${minutes}分钟`
  }
  return `${minutes}分钟`
})

function toggleAerator() {
  // 这里应该调用实际的API
  console.log(`切换增氧机状态: ${isRunning.value ? '停止' : '启动'}`)
}

function setSpeed(newSpeed: number) {
  // 这里应该调用实际的API
  console.log(`设置增氧机档位: ${newSpeed}档`)
}
</script>

<template>
  <div class="aerator-control-card glass-card">
    <div class="control-header">
      <div class="control-title">
        <img src="/assets/icons/fan.svg" alt="增氧机" class="title-icon" width="20" height="20" />
        <h3>智能增氧控制</h3>
      </div>

      <div class="status-indicator">
        <span class="status-dot" :style="{ background: statusColor }" />
        <span class="status-text">{{ statusText }}</span>
      </div>
    </div>

    <div class="control-body">
      <!-- 增氧机图标和状态 -->
      <div class="aerator-display">
        <div class="fan-icon-wrapper">
          <div class="fan-icon">
            <svg viewBox="0 0 100 100" width="80" height="80" :class="{ spinning: isRunning }">
              <circle cx="50" cy="50" r="48" fill="none" stroke="var(--sky-200)" stroke-width="2" />
              <circle cx="50" cy="50" r="40" fill="none" stroke="var(--primary)" stroke-width="3" />
              <g transform="rotate(0, 50, 50)">
                <path d="M50,10 L50,90" stroke="var(--primary)" stroke-width="2" />
                <path d="M10,50 L90,50" stroke="var(--primary)" stroke-width="2" />
              </g>
              <circle cx="50" cy="50" r="12" fill="var(--sky-50)" stroke="var(--primary)" stroke-width="2" />
            </svg>
        </div>

          <div class="aerator-info">
            <div class="pond-name">{{ pondName || '一号塘' }}·叶轮增氧机</div>
            <div class="aerator-status">
              <span class="status-text-large" :style="{ color: statusColor }">{{ statusText }}</span>
              <div class="runtime-info">
                已运行 <span class="runtime-text">{{ runtimeText }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 阈值参数 -->
      <div class="thresholds-grid">
        <div class="threshold-item">
          <div class="threshold-label">开机阈值</div>
          <div class="threshold-value">{{ thresholds.on.toFixed(1) }} mg/L</div>
        </div>
        <div class="threshold-item">
          <div class="threshold-label">停机阈值</div>
          <div class="threshold-value">{{ thresholds.off.toFixed(1) }} mg/L</div>
        </div>
        <div class="threshold-item">
          <div class="threshold-label">安全底线</div>
          <div class="threshold-value">{{ thresholds.safety.toFixed(1) }} mg/L</div>
        </div>
      </div>

      <!-- 控制按钮 -->
      <div class="control-actions">
        <button
          class="control-btn primary"
          :class="{ 'btn-off': isRunning, 'btn-on': !isRunning }"
          @click="toggleAerator"
        >
          <img :src="`/assets/icons/${isRunning ? 'pause' : 'play'}.svg`" :alt="isRunning ? '停止' : '启动'" width="16" height="16" />
          {{ isRunning ? '手动停机' : '手动增氧' }}
        </button>
      </div>

      <!-- 增氧档位 -->
      <div class="speed-control">
        <div class="speed-label">增氧档位</div>
        <div class="speed-buttons">
          <button
            v-for="level in [1, 2, 3, 4]"
            :key="level"
            class="speed-btn"
            :class="{ 'is-active': speed === level }"
            @click="setSpeed(level)"
          >
            {{ level }}档
          </button>
        </div>
      </div>
    </div>

    <div class="control-footer">
      <button class="settings-btn">
        <img src="/assets/icons/settings.svg" alt="设置" width="14" height="14" />
        设备设置
      </button>
    </div>
  </div>
</template>

<style scoped>
.aerator-control-card {
  display: flex;
  flex-direction: column;
  height: 100%;
  border-radius: var(--radius);
  padding: 24px;
  backdrop-filter: blur(14px) saturate(125%);
}

.control-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 24px;
}

.control-title {
  display: flex;
  align-items: center;
  gap: 10px;
}

.title-icon {
  color: var(--primary);
}

.control-title h3 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--ink);
}

.status-indicator {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  border-radius: 999px;
  background: var(--success-soft);
}

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.status-text {
  font-size: 14px;
  font-weight: 600;
  color: var(--success);
}

.control-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.aerator-display {
  display: flex;
  justify-content: center;
}

.fan-icon-wrapper {
  display: flex;
  align-items: center;
  gap: 20px;
}

.fan-icon {
  position: relative;
}

.fan-icon svg {
  transition: opacity var(--transition-fast);
}

.fan-icon svg.spinning {
  animation: spin 2s linear infinite;
}

@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.aerator-info {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.pond-name {
  font-size: 15px;
  font-weight: 600;
  color: var(--ink);
}

.aerator-status {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.status-text-large {
  font-size: 22px;
  font-weight: 700;
  line-height: 1.2;
}

.runtime-info {
  font-size: 14px;
  color: var(--muted);
}

.runtime-text {
  font-weight: 600;
  color: var(--ink-2);
}

.thresholds-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
  padding: 20px;
  background: var(--sky-50);
  border-radius: var(--radius);
  border: 1px solid var(--border);
}

.threshold-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.threshold-label {
  font-size: 13px;
  color: var(--muted);
}

.threshold-value {
  font-size: 16px;
  font-weight: 600;
  color: var(--ink);
  font-family: var(--font-mono);
}

.control-actions {
  display: flex;
  justify-content: center;
}

.control-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  height: 48px;
  border-radius: var(--radius-md);
  border: none;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
  transition: background var(--transition-fast), transform var(--transition-fast);
}

.control-btn:hover {
  transform: translateY(-2px);
}

.control-btn.primary {
  background: linear-gradient(135deg, var(--primary), var(--cyan));
  color: white;
}

.control-btn.primary:hover {
  background: linear-gradient(135deg, var(--primary-strong), var(--cyan));
}

.speed-control {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.speed-label {
  font-size: 14px;
  color: var(--muted);
}

.speed-buttons {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}

.speed-btn {
  padding: 10px 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--glass);
  color: var(--ink-2);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: background var(--transition-fast), color var(--transition-fast);
}

.speed-btn:hover {
  background: var(--glass-strong);
  color: var(--ink);
}

.speed-btn.is-active {
  background: var(--primary-soft);
  border-color: var(--primary);
  color: var(--primary-strong);
  font-weight: 600;
}

.control-footer {
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid var(--border);
  display: flex;
  justify-content: flex-end;
}

.settings-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 16px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: transparent;
  color: var(--ink-2);
  font-size: 14px;
  cursor: pointer;
  transition: background var(--transition-fast), color var(--transition-fast);
}

.settings-btn:hover {
  background: var(--sky-50);
  color: var(--ink);
}

/* 响应式 */
@media (max-width: 768px) {
  .aerator-control-card {
    padding: 20px;
  }

  .thresholds-grid {
    grid-template-columns: 1fr;
    gap: 12px;
  }

  .speed-buttons {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>

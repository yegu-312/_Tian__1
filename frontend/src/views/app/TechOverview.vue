<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'
import DataGlowCard from '@/components/tech/DataGlowCard.vue'

interface ChartData {
  time: string
  dissolvedOxygen: number
  temperature: number
  pH: number
  ammonia: number
}

const route = useRoute()

// 页面标题
const pageTitle = computed(() => route.meta.title || '鱼塘运行总览')
const pageSubtitle = computed(() => route.meta.sub || '溶解氧、水温与增氧机的实时状态')

// 模拟实时数据
const realtimeData = ref({
  dissolvedOxygen: { value: 5.10, trend: 'down' as const },
  temperature: { value: 26.88, trend: 'stable' as const },
  pH: { value: 7.63, trend: 'stable' as const },
  ammonia: { value: 0.222, trend: 'up' as const }
})

// 图表数据
const chartData = ref<ChartData[]>([
  { time: '00:00', dissolvedOxygen: 5.8, temperature: 26.5, pH: 7.6, ammonia: 0.18 },
  { time: '04:00', dissolvedOxygen: 5.6, temperature: 26.3, pH: 7.65, ammonia: 0.20 },
  { time: '08:00', dissolvedOxygen: 5.4, temperature: 26.8, pH: 7.62, ammonia: 0.22 },
  { time: '12:00', dissolvedOxygen: 5.2, temperature: 27.2, pH: 7.64, ammonia: 0.21 },
  { time: '16:00', dissolvedOxygen: 5.1, temperature: 26.9, pH: 7.63, ammonia: 0.222 },
])

// 设备状态
const aeratorStatus = ref({
  running: false,
  startupThreshold: 4.0,
  shutdownThreshold: 6.0,
  safetyLine: 2.5
})

const electricityData = ref({
  today: 24.73,
  consumption: 36.78,
  runningTime: 16,
  price: 0.720
})

// 天气数据
const weatherData = ref({
  temp: 27,
  condition: '中雨',
  humidity: 85,
  wind: '东北风 2级'
})

// 定时更新数据
let dataTimer: NodeJS.Timeout

const updateRealtimeData = () => {
  // 模拟数据波动
  realtimeData.value = {
    dissolvedOxygen: {
      value: Math.max(2, Math.min(8, realtimeData.value.dissolvedOxygen.value + (Math.random() - 0.5) * 0.1)),
      trend: Math.random() > 0.5 ? 'up' : 'down'
    },
    temperature: {
      value: Math.max(20, Math.min(35, realtimeData.value.temperature.value + (Math.random() - 0.5) * 0.1)),
      trend: 'stable'
    },
    pH: {
      value: Math.max(6, Math.min(9, realtimeData.value.pH.value + (Math.random() - 0.5) * 0.05)),
      trend: 'stable'
    },
    ammonia: {
      value: Math.max(0.1, Math.min(1, realtimeData.value.ammonia.value + (Math.random() - 0.5) * 0.01)),
      trend: Math.random() > 0.5 ? 'up' : 'down'
    }
  }

  // 更新图表数据
  const lastTime = parseInt(chartData.value[chartData.value.length - 1].time.split(':')[0])
  const newTime = `${(lastTime + 1) % 24}:00`

  chartData.value.push({
    time: newTime,
    dissolvedOxygen: realtimeData.value.dissolvedOxygen.value,
    temperature: realtimeData.value.temperature.value,
    pH: realtimeData.value.pH.value,
    ammonia: realtimeData.value.ammonia.value
  })

  if (chartData.value.length > 10) {
    chartData.value = chartData.value.slice(-10)
  }

  // 自动控制增氧机
  if (realtimeData.value.dissolvedOxygen.value < aeratorStatus.value.startupThreshold) {
    aeratorStatus.value.running = true
  } else if (realtimeData.value.dissolvedOxygen.value > aeratorStatus.value.shutdownThreshold) {
    aeratorStatus.value.running = false
  }
}

// 设备控制
const toggleAerator = () => {
  aeratorStatus.value.running = !aeratorStatus.value.running
}

// 生命周期
onMounted(() => {
  dataTimer = setInterval(updateRealtimeData, 5000)
})

onBeforeUnmount(() => {
  if (dataTimer) {
    clearInterval(dataTimer)
  }
})

// 计算溶氧状态
const dissolvedOxygenStatus = computed(() => {
  const value = realtimeData.value.dissolvedOxygen.value
  if (value >= 5) return 'good'
  if (value >= 4) return 'warning'
  return 'danger'
})

// 计算温度状态
const temperatureStatus = computed(() => {
  const value = realtimeData.value.temperature.value
  if (value >= 18 && value <= 32) return 'good'
  return 'warning'
})

// 计算pH状态
const pHStatus = computed(() => {
  const value = realtimeData.value.pH.value
  if (value >= 6.5 && value <= 8.5) return 'good'
  return 'warning'
})

// 计算氨氮状态
const ammoniaStatus = computed(() => {
  const value = realtimeData.value.ammonia.value
  if (value <= 0.5) return 'good'
  return 'warning'
})
</script>

<template>
  <div class="tech-overview">
    <!-- 页面标题 -->
    <div class="page-header">
      <h1 class="page-title">{{ pageTitle }}</h1>
      <p class="page-subtitle">{{ pageSubtitle }}</p>
    </div>

    <!-- 实时数据卡片网格 -->
    <div class="data-grid">
      <div class="grid-column">
        <DataGlowCard
          title="溶解氧"
          :value="realtimeData.dissolvedOxygen.value.toFixed(2)"
          unit="mg/L"
          icon="💧"
          :status="dissolvedOxygenStatus"
          :trend="realtimeData.dissolvedOxygen.trend"
          glow
        >
          <template #footer>
            <div class="card-footer">
              <span>安全范围: 4.0-6.0 mg/L</span>
              <span class="status-badge" :data-status="dissolvedOxygenStatus">
                {{ dissolvedOxygenStatus === 'good' ? '正常' : dissolvedOxygenStatus === 'warning' ? '注意' : '危险' }}
              </span>
            </div>
          </template>
        </DataGlowCard>

        <div class="tech-card chart-card">
          <div class="chart-header">
            <h3 class="chart-title">溶氧趋势</h3>
            <div class="chart-controls">
              <button class="chart-btn active">24小时</button>
              <button class="chart-btn">7天</button>
              <button class="chart-btn">30天</button>
            </div>
          </div>
          <div class="chart-container">
            <div class="chart-grid">
              <div v-for="level in [7, 5, 4, 2]" :key="level" class="grid-line">
                <span class="grid-label">{{ level }} mg/L</span>
              </div>
            </div>
            <div class="chart-line">
              <div
                v-for="(data, index) in chartData"
                :key="index"
                class="data-point"
                :style="{
                  left: `${(index / (chartData.length - 1)) * 100}%`,
                  bottom: `${(data.dissolvedOxygen / 8) * 100}%`
                }"
              >
                <div class="point-tooltip">
                  {{ data.time }}: {{ data.dissolvedOxygen.toFixed(2) }} mg/L
                </div>
              </div>
            </div>
          </div>
          <div class="chart-footer">
            <span>预测模型仅供参考，实际值以传感器为准</span>
          </div>
        </div>
      </div>

      <div class="grid-column">
        <div class="metrics-row">
          <DataGlowCard
            title="水温"
            :value="realtimeData.temperature.value.toFixed(2)"
            unit="°C"
            icon="🌡️"
            :status="temperatureStatus"
            :trend="realtimeData.temperature.trend"
            compact
          >
            <template #footer>
              <div class="card-footer">
                <span>适宜范围: 18-32°C</span>
              </div>
            </template>
          </DataGlowCard>

          <DataGlowCard
            title="PH值"
            :value="realtimeData.pH.value.toFixed(2)"
            icon="🧪"
            :status="pHStatus"
            :trend="realtimeData.pH.trend"
            compact
          >
            <template #footer>
              <div class="card-footer">
                <span>适宜范围: 6.5-8.5</span>
              </div>
            </template>
          </DataGlowCard>
        </div>

        <DataGlowCard
          title="氨氮"
          :value="realtimeData.ammonia.value.toFixed(3)"
          unit="mg/L"
          icon="⚠️"
          :status="ammoniaStatus"
          :trend="realtimeData.ammonia.trend"
          glow
        >
          <template #footer>
            <div class="card-footer">
              <span>安全上限: 0.5 mg/L</span>
              <span class="update-time">更新时间: {{ new Date().toLocaleTimeString('zh-CN', { hour12: false }) }}</span>
            </div>
          </template>
        </DataGlowCard>

        <div class="tech-card control-card">
          <div class="control-header">
            <h3 class="control-title">增氧机控制</h3>
            <div class="control-status" :data-status="aeratorStatus.running ? 'good' : 'muted'">
              {{ aeratorStatus.running ? '运行中' : '已停机' }}
            </div>
          </div>

          <div class="control-settings">
            <div class="setting-item">
              <span class="setting-label">开机阈值</span>
              <span class="setting-value">{{ aeratorStatus.startupThreshold }} mg/L</span>
            </div>
            <div class="setting-item">
              <span class="setting-label">停机阈值</span>
              <span class="setting-value">{{ aeratorStatus.shutdownThreshold }} mg/L</span>
            </div>
            <div class="setting-item">
              <span class="setting-label">安全红线</span>
              <span class="setting-value danger">{{ aeratorStatus.safetyLine }} mg/L</span>
            </div>
          </div>

          <div class="control-actions">
            <button class="tech-button" :class="{ primary: !aeratorStatus.running }" @click="toggleAerator">
              {{ aeratorStatus.running ? '停止' : '启动' }}
            </button>
            <button class="tech-button">手动控制</button>
          </div>
        </div>

        <div class="tech-card energy-card">
          <div class="energy-header">
            <h3 class="energy-title">今日电费</h3>
            <div class="energy-total">¥{{ electricityData.today }}</div>
          </div>

          <div class="energy-details">
            <div class="detail-item">
              <span class="detail-label">用电量</span>
              <span class="detail-value">{{ electricityData.consumption }} kWh</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">运行时长</span>
              <span class="detail-value">{{ electricityData.runningTime }} h</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">当前电价</span>
              <span class="detail-value">{{ electricityData.price }} 元/kWh</span>
            </div>
          </div>

          <div class="energy-chart">
            <div class="chart-bar" style="width: 70%" data-period="峰时"></div>
            <div class="chart-bar" style="width: 20%" data-period="平时"></div>
            <div class="chart-bar" style="width: 10%" data-period="谷时"></div>
          </div>
        </div>
      </div>
    </div>

    <!-- 天气信息 -->
    <div class="weather-info">
      <div class="weather-icon">{{ weatherData.condition === '中雨' ? '🌧️' : '☀️' }}</div>
      <div class="weather-details">
        <div class="weather-temp">{{ weatherData.temp }}°C</div>
        <div class="weather-condition">{{ weatherData.condition }}</div>
        <div class="weather-meta">湿度 {{ weatherData.humidity }}% · {{ weatherData.wind }}</div>
      </div>
    </div>

    <!-- 智能监控区域 -->
    <div class="monitor-section">
      <div class="section-header">
        <h2 class="section-title">智能入网识别</h2>
        <div class="section-badge" data-status="warning">YOLOv8</div>
      </div>

      <div class="monitor-container">
        <div class="video-placeholder">
          <div class="video-overlay">
            <span class="overlay-text">视频监控画面</span>
            <span class="overlay-status" data-status="danger">未启动</span>
          </div>
        </div>

        <div class="monitor-controls">
          <input class="tech-input" placeholder="rtsp:// - 或 http(s):// - .mp4" />
          <div class="control-buttons">
            <button class="tech-button primary">开始监控</button>
            <button class="tech-button">本地视频</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tech-overview {
  padding: var(--tech-space-lg);
}

.page-header {
  margin-bottom: var(--tech-space-xl);
}

.page-title {
  font-size: 28px;
  font-weight: 600;
  color: var(--tech-text-primary);
  margin: 0 0 var(--tech-space-sm);
  background: linear-gradient(90deg, var(--tech-primary), var(--tech-accent));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.page-subtitle {
  font-size: 14px;
  color: var(--tech-text-secondary);
  margin: 0;
}

.data-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--tech-space-xl);
  margin-bottom: var(--tech-space-xl);
}

.grid-column {
  display: flex;
  flex-direction: column;
  gap: var(--tech-space-lg);
}

.metrics-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--tech-space-lg);
}

.tech-card {
  background: var(--tech-bg-card);
  border: var(--tech-border-primary);
  border-radius: var(--tech-radius-lg);
  padding: var(--tech-space-lg);
  transition: all var(--tech-transition-normal);
}

.tech-card:hover {
  border-color: rgba(255, 255, 255, 0.15);
  transform: translateY(-2px);
  box-shadow: var(--tech-shadow-lg);
}

.card-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: var(--tech-space-md);
  padding-top: var(--tech-space-md);
  border-top: var(--tech-border-secondary);
  font-size: 12px;
  color: var(--tech-text-tertiary);
}

.status-badge {
  padding: 2px 8px;
  border-radius: var(--tech-radius-round);
  font-size: 11px;
  font-weight: 600;
}

.status-badge[data-status="good"] {
  background: rgba(0, 255, 136, 0.1);
  color: var(--tech-data-good);
}

.status-badge[data-status="warning"] {
  background: rgba(255, 170, 0, 0.1);
  color: var(--tech-data-warning);
}

.status-badge[data-status="danger"] {
  background: rgba(255, 51, 102, 0.1);
  color: var(--tech-data-danger);
}

/* 图表卡片 */
.chart-card {
  height: 400px;
  display: flex;
  flex-direction: column;
}

.chart-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--tech-space-lg);
}

.chart-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--tech-text-primary);
  margin: 0;
}

.chart-controls {
  display: flex;
  gap: var(--tech-space-xs);
}

.chart-btn {
  padding: var(--tech-space-xs) var(--tech-space-md);
  background: rgba(255, 255, 255, 0.05);
  border: var(--tech-border-primary);
  border-radius: var(--tech-radius-md);
  color: var(--tech-text-secondary);
  font-size: 12px;
  cursor: pointer;
  transition: all var(--tech-transition-fast);
}

.chart-btn:hover {
  background: rgba(255, 255, 255, 0.08);
}

.chart-btn.active {
  background: var(--tech-primary);
  border-color: var(--tech-primary);
  color: white;
}

.chart-container {
  flex: 1;
  position: relative;
  margin-bottom: var(--tech-space-lg);
}

.chart-grid {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.grid-line {
  border-top: 1px solid rgba(255, 255, 255, 0.1);
  padding-top: 4px;
}

.grid-label {
  font-size: 11px;
  color: var(--tech-text-tertiary);
}

.chart-line {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
}

.data-point {
  position: absolute;
  width: 8px;
  height: 8px;
  background: var(--tech-primary);
  border-radius: 50%;
  transform: translate(-50%, 50%);
  cursor: pointer;
  transition: all var(--tech-transition-fast);
}

.data-point:hover {
  width: 12px;
  height: 12px;
  background: var(--tech-primary-light);
  box-shadow: 0 0 12px var(--tech-primary);
}

.point-tooltip {
  position: absolute;
  bottom: 100%;
  left: 50%;
  transform: translateX(-50%);
  padding: var(--tech-space-xs) var(--tech-space-sm);
  background: rgba(0, 0, 0, 0.8);
  border: var(--tech-border-primary);
  border-radius: var(--tech-radius-md);
  font-size: 11px;
  color: var(--tech-text-primary);
  white-space: nowrap;
  opacity: 0;
  pointer-events: none;
  transition: opacity var(--tech-transition-fast);
}

.data-point:hover .point-tooltip {
  opacity: 1;
}

.chart-footer {
  font-size: 11px;
  color: var(--tech-text-tertiary);
  text-align: center;
}

/* 控制卡片 */
.control-card {
  height: 240px;
  display: flex;
  flex-direction: column;
}

.control-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--tech-space-lg);
}

.control-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--tech-text-primary);
  margin: 0;
}

.control-status {
  padding: var(--tech-space-xs) var(--tech-space-md);
  border-radius: var(--tech-radius-round);
  font-size: 12px;
  font-weight: 600;
}

.control-status[data-status="good"] {
  background: rgba(0, 255, 136, 0.1);
  color: var(--tech-data-good);
}

.control-status[data-status="muted"] {
  background: rgba(255, 255, 255, 0.05);
  color: var(--tech-text-tertiary);
}

.control-settings {
  display: flex;
  flex-direction: column;
  gap: var(--tech-space-md);
  margin-bottom: var(--tech-space-lg);
}

.setting-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: var(--tech-space-sm);
  background: rgba(255, 255, 255, 0.03);
  border-radius: var(--tech-radius-md);
}

.setting-label {
  font-size: 14px;
  color: var(--tech-text-secondary);
}

.setting-value {
  font-size: 14px;
  font-weight: 600;
  color: var(--tech-text-primary);
  font-family: var(--tech-font-mono);
}

.setting-value.danger {
  color: var(--tech-error);
}

.control-actions {
  display: flex;
  gap: var(--tech-space-md);
  margin-top: auto;
}

/* 能源卡片 */
.energy-card {
  height: 240px;
  display: flex;
  flex-direction: column;
}

.energy-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--tech-space-lg);
}

.energy-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--tech-text-primary);
  margin: 0;
}

.energy-total {
  font-size: 24px;
  font-weight: 700;
  color: var(--tech-primary);
}

.energy-details {
  display: flex;
  flex-direction: column;
  gap: var(--tech-space-md);
  margin-bottom: var(--tech-space-lg);
}

.detail-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.detail-label {
  font-size: 14px;
  color: var(--tech-text-secondary);
}

.detail-value {
  font-size: 14px;
  font-weight: 600;
  color: var(--tech-text-primary);
  font-family: var(--tech-font-mono);
}

.energy-chart {
  display: flex;
  height: 24px;
  border-radius: var(--tech-radius-md);
  overflow: hidden;
  margin-top: auto;
}

.chart-bar {
  position: relative;
  height: 100%;
  transition: width var(--tech-transition-normal);
}

.chart-bar::after {
  content: attr(data-period);
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  font-size: 10px;
  color: white;
  font-weight: 600;
}

.chart-bar:nth-child(1) {
  background: var(--tech-error);
}

.chart-bar:nth-child(2) {
  background: var(--tech-warning);
}

.chart-bar:nth-child(3) {
  background: var(--tech-success);
}

/* 天气信息 */
.weather-info {
  display: flex;
  align-items: center;
  gap: var(--tech-space-lg);
  padding: var(--tech-space-lg);
  background: var(--tech-bg-card);
  border: var(--tech-border-primary);
  border-radius: var(--tech-radius-lg);
  margin-bottom: var(--tech-space-xl);
}

.weather-icon {
  font-size: 48px;
}

.weather-details {
  flex: 1;
}

.weather-temp {
  font-size: 32px;
  font-weight: 700;
  color: var(--tech-text-primary);
  margin-bottom: var(--tech-space-xs);
}

.weather-condition {
  font-size: 16px;
  color: var(--tech-text-secondary);
  margin-bottom: var(--tech-space-xs);
}

.weather-meta {
  font-size: 12px;
  color: var(--tech-text-tertiary);
}

/* 监控区域 */
.monitor-section {
  background: var(--tech-bg-card);
  border: var(--tech-border-primary);
  border-radius: var(--tech-radius-lg);
  padding: var(--tech-space-lg);
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--tech-space-lg);
}

.section-title {
  font-size: 18px;
  font-weight: 600;
  color: var(--tech-text-primary);
  margin: 0;
}

.section-badge {
  padding: var(--tech-space-xs) var(--tech-space-md);
  background: rgba(109, 99, 224, 0.1);
  border: 1px solid rgba(109, 99, 224, 0.3);
  border-radius: var(--tech-radius-round);
  font-size: 12px;
  font-weight: 600;
  color: var(--tech-accent);
  font-family: var(--tech-font-mono);
}

.monitor-container {
  display: flex;
  flex-direction: column;
  gap: var(--tech-space-lg);
}

.video-placeholder {
  position: relative;
  height: 300px;
  background: linear-gradient(135deg, #0f2630, #1a3847);
  border: var(--tech-border-primary);
  border-radius: var(--tech-radius-lg);
  overflow: hidden;
}

.video-overlay {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--tech-space-md);
}

.overlay-text {
  font-size: 16px;
  color: var(--tech-text-secondary);
}

.overlay-status {
  padding: var(--tech-space-xs) var(--tech-space-md);
  background: rgba(255, 71, 87, 0.1);
  border: 1px solid rgba(255, 71, 87, 0.3);
  border-radius: var(--tech-radius-round);
  font-size: 12px;
  font-weight: 600;
  color: var(--tech-error);
}

.monitor-controls {
  display: flex;
  gap: var(--tech-space-md);
}

.control-buttons {
  display: flex;
  gap: var(--tech-space-md);
}

.update-time {
  font-family: var(--tech-font-mono);
  font-size: 11px;
}

/* 响应式设计 */
@media (max-width: 1200px) {
  .data-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 768px) {
  .tech-overview {
    padding: var(--tech-space-md);
  }

  .metrics-row {
    grid-template-columns: 1fr;
  }

  .control-actions {
    flex-direction: column;
  }

  .monitor-controls {
    flex-direction: column;
  }

  .control-buttons {
    flex-direction: column;
  }

  .weather-info {
    flex-direction: column;
    text-align: center;
    gap: var(--tech-space-md);
  }
}

@media (max-width: 480px) {
  .page-title {
    font-size: 24px;
  }

  .chart-controls {
    flex-wrap: wrap;
  }

  .chart-btn {
    flex: 1;
    text-align: center;
  }
}
</style>
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useRouter } from 'vue-router'
import { useRealtimeStore } from '@/stores/realtime'
import { usePondStore } from '@/stores/pond'
import { useAuthStore } from '@/stores/auth'
import { useUiStore } from '@/stores/ui'
import { alertApi, electricityApi } from '@/api/farm'
import type { Alert, ElectricityCost, Realtime } from '@/api/types'
import { clockTime, doLevel, num } from '@/utils/format'
import IntrusionMonitor from '@/components/vision/IntrusionMonitor.vue'
import VideoPreviewCard from '@/components/reference/VideoPreviewCard.vue'
import MetricCard from '@/components/reference/MetricCard.vue'
import OxygenTrendChart from '@/components/reference/OxygenTrendChart.vue'
import AeratorControl from '@/components/reference/AeratorControl.vue'
import RecentAlerts from '@/components/reference/RecentAlerts.vue'
import DailySummary from '@/components/reference/DailySummary.vue'
import { useHourlyHistory } from '@/composables/useHourlyHistory'

const router = useRouter()
const realtime = useRealtimeStore()
const pondStore = usePondStore()
const auth = useAuthStore()
const ui = useUiStore()

const { data: live } = storeToRefs(realtime)
const { activeId, activePond, hasActivePonds } = storeToRefs(pondStore)
const alerts = ref<Alert[]>([])
const cost = ref<ElectricityCost | null>(null)
const videoOpen = ref(false)
const { points: hourlyPoints } = useHourlyHistory(activeId)

type Status = 'good' | 'warning' | 'danger'

interface MetricItem {
  key: string
  title: string
  icon: string
  value: string
  unit: string
  status: Status
  hint: string
}

const personName = computed(() => auth.displayName.split('·').pop() || auth.displayName)

const doStatus = computed<Status>(() => {
  const level = doLevel(live.value?.currentDo, live.value?.thresholds.safetyFloor ?? 3)
  return level === 'good' ? 'good' : level === 'warn' ? 'warning' : 'danger'
})

const metrics = computed<MetricItem[]>(() => {
  const data = live.value
  if (!data) return []

  return [
    {
      key: 'do',
      title: '溶解氧',
      icon: 'fish',
      value: num(data.currentDo),
      unit: 'mg/L',
      status: doStatus.value,
      hint: `安全底线 ${num(data.thresholds.safetyFloor, 1)} mg/L`,
    },
    {
      key: 'temp',
      title: '水温',
      icon: 'thermometer-sun',
      value: num(data.temperature),
      unit: '℃',
      status: data.temperatureStatus.status === 'normal' ? 'good' : 'warning',
      hint: data.temperatureStatus.statusDesc,
    },
    {
      key: 'ph',
      title: 'pH',
      icon: 'flask',
      value: num(data.ph),
      unit: '',
      status: ['good', 'optimal'].includes(data.phStatus.statusCode) ? 'good' : 'warning',
      hint: data.phStatus.statusDesc,
    },
    {
      key: 'nh3',
      title: '氨氮',
      icon: 'waves',
      value: num(data.ammonia, 3),
      unit: 'mg/L',
      status: 'good',
      hint: `鱼塘时间 ${clockTime(data.pondTime)}`,
    },
  ]
})

const chartData = computed<Realtime | null>(() => {
  const data = live.value
  if (!data) return null
  const hourly = hourlyPoints.value
  if (!hourly.length) return data

  const last = hourly[hourly.length - 1]
  return {
    ...data,
    pondTime: last.time,
    elapsedMinutes: 0,
    history: hourly.map((point, index) => ({
      minuteOffset: index,
      doValue: point.doValue,
      temperature: point.temperature,
      aeratorOn: point.aeratorOn,
      ph: point.ph,
      ammonia: point.ammonia,
      pondTime: point.time,
    })),
    prediction: [],
  }
})

async function loadRecentAlerts() {
  try {
    alerts.value = (await alertApi.list({ size: 3 })).records
  } catch (e) {
    ui.error('最新告警刷新失败：' + (e as Error).message)
  }
}

function onAlertRaised() {
  void loadRecentAlerts()
  void ui.loadPendingAlerts()
}

onMounted(async () => {
  void loadRecentAlerts()
  try {
    cost.value = await electricityApi.cost(pondStore.activeId ?? undefined)
  } catch (e) {
    ui.error((e as Error).message)
  }
})
</script>

<template>
  <div class="overview">
    <section class="welcome">
      <h1>您好，{{ personName }}</h1>
      <p>欢迎使用 AquaGuard 智慧鱼塘管理平台</p>
    </section>

    <div v-if="!hasActivePonds" class="glass-card placeholder">
      还没有可用的鱼塘，先去「鱼塘管理」新增或提交建塘申请。
    </div>

    <div v-else-if="!live" class="glass-card placeholder">
      正在连接鱼塘数据，每 3 秒回传一次…
    </div>

    <template v-else>
      <section class="metrics">
        <MetricCard
          v-for="metric in metrics"
          :key="metric.key"
          :title="metric.title"
          :icon="metric.icon"
          :value="metric.value"
          :unit="metric.unit"
          :status="metric.status"
          :hint="metric.hint"
        />
      </section>

      <section class="row-chart">
        <OxygenTrendChart v-if="chartData" :live-data="chartData" />
        <AeratorControl
          :live="live"
          :pond-name="activePond?.pondName"
          @settings="router.push('/aerator')"
        />
      </section>

      <section class="row-cards">
        <VideoPreviewCard
          :pond-name="activePond?.pondName"
          @open="videoOpen = true"
        />
        <RecentAlerts :alerts="alerts" @more="router.push('/alerts')" />
        <DailySummary :cost="cost" @more="router.push('/electricity')" />
      </section>
    </template>

    <Teleport to="body">
      <div v-if="videoOpen" class="vision-modal" @click.self="videoOpen = false">
        <div class="vision-dialog">
          <button type="button" class="vision-close" aria-label="关闭" @click="videoOpen = false">×</button>
          <IntrusionMonitor :pond-id="pondStore.activeId ?? undefined" @alert-raised="onAlertRaised" />
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.overview {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.welcome h1 {
  margin: 0 0 4px;
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -0.4px;
  color: var(--ink);
}

.welcome p {
  margin: 0;
  font-size: 14px;
  color: var(--ink-2);
}

.placeholder {
  padding: 32px;
  text-align: center;
  color: var(--ink-2);
  font-size: 14.5px;
}

.metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
}

.row-chart {
  display: grid;
  grid-template-columns: minmax(0, 2.1fr) minmax(0, 1fr);
  gap: 16px;
  align-items: stretch;
}

.row-cards {
  display: grid;
  grid-template-columns: 1.05fr 1.05fr 1fr;
  gap: 16px;
  align-items: stretch;
}

.vision-modal {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(7, 31, 49, 0.52);
  backdrop-filter: blur(5px);
}

.vision-dialog {
  position: relative;
  width: min(1120px, 94vw);
  max-height: 88vh;
  overflow: auto;
  padding: 10px;
  border-radius: var(--radius-lg);
  background: var(--glass-strong);
  border: 1px solid var(--glass-border);
  box-shadow: var(--shadow-lg);
}

.vision-close {
  position: absolute;
  top: 10px;
  right: 12px;
  z-index: 2;
  width: 30px;
  height: 30px;
  border: 1px solid var(--glass-border);
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.78);
  color: var(--ink-2);
  font-size: 20px;
  line-height: 1;
  cursor: pointer;
}

@media (max-width: 1400px) {
  .metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .row-chart {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 1180px) {
  .row-cards {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 960px) {
  .metrics,
  .row-cards {
    grid-template-columns: minmax(0, 1fr);
  }

  .welcome h1 {
    font-size: 22px;
  }
}
</style>

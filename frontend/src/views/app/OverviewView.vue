<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useRouter } from 'vue-router'
import { useRealtimeStore } from '@/stores/realtime'
import { usePondStore } from '@/stores/pond'
import { useUiStore } from '@/stores/ui'
import { useAuthStore } from '@/stores/auth'
import { aeratorApi, alertApi, clockApi, electricityApi } from '@/api/farm'
import type { Alert, ElectricityCost } from '@/api/types'
import { clockTime, doLevel, num } from '@/utils/format'
import IntrusionMonitor from '@/components/vision/IntrusionMonitor.vue'
import MetricCard from '@/components/reference/MetricCard.vue'
import OxygenTrendChart from '@/components/reference/OxygenTrendChart.vue'
import AeratorControl from '@/components/reference/AeratorControl.vue'
import RecentAlerts from '@/components/reference/RecentAlerts.vue'
import DailySummary from '@/components/reference/DailySummary.vue'

const router = useRouter()
const realtime = useRealtimeStore()
const pondStore = usePondStore()
const ui = useUiStore()
const auth = useAuthStore()

const { data: live } = storeToRefs(realtime)
const { activePond, hasActivePonds } = storeToRefs(pondStore)
const { pendingAlerts } = storeToRefs(ui)

const busy = ref(false)
const alerts = ref<Alert[]>([])
const cost = ref<ElectricityCost | null>(null)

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

async function loadSide() {
  const [alertPage, costData] = await Promise.all([
    alertApi.list({ size: 4 }),
    electricityApi.cost(pondStore.activeId ?? undefined),
  ])
  alerts.value = alertPage.records
  cost.value = costData
}

async function toggleAerator() {
  if (!live.value) return
  busy.value = true
  try {
    await aeratorApi.manual(!live.value.aeratorOn, pondStore.activeId ?? undefined)
    await realtime.refresh(pondStore.activeId)
    ui.success(live.value.aeratorOn ? '增氧机已停机' : '增氧机已启动')
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    busy.value = false
  }
}

async function setSpeed(value: number) {
  try {
    await clockApi.speed(value, pondStore.activeId ?? undefined)
    await realtime.refresh(pondStore.activeId)
  } catch (e) {
    ui.error((e as Error).message)
  }
}

onMounted(loadSide)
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
        <OxygenTrendChart :live-data="live" />
        <AeratorControl
          :live="live"
          :pond-name="activePond?.pondName"
          :busy="busy"
          @toggle="toggleAerator"
          @speed="setSpeed"
        />
      </section>

      <section class="row-cards">
        <RecentAlerts
          :alerts="alerts"
          :pending="pendingAlerts"
          @more="router.push('/alerts')"
        />
        <DailySummary :cost="cost" @more="router.push('/electricity')" />
      </section>

      <section class="vision-panel glass-card">
        <IntrusionMonitor :pond-id="pondStore.activeId ?? undefined" />
      </section>
    </template>
  </div>
</template>

<style scoped>
.overview {
  display: flex;
  flex-direction: column;
  gap: 22px;
}

.welcome h1 {
  margin: 0 0 6px;
  font-size: 28px;
  font-weight: 700;
  letter-spacing: -0.4px;
  color: var(--ink);
}

.welcome p {
  margin: 0;
  font-size: 15px;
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
  gap: 18px;
}

.row-chart {
  display: grid;
  grid-template-columns: minmax(0, 2.1fr) minmax(0, 1fr);
  gap: 22px;
  align-items: stretch;
}

.vision-panel {
  padding: 8px 10px;
}

.vision-panel :deep(.card) {
  background: transparent;
  border: none;
  box-shadow: none;
  overflow: visible;
}

.row-cards {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 22px;
  align-items: stretch;
}

@media (max-width: 1400px) {
  .metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .row-chart {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 960px) {
  .metrics,
  .row-cards {
    grid-template-columns: minmax(0, 1fr);
  }

  .welcome h1 {
    font-size: 24px;
  }
}
</style>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useRealtimeStore } from '@/stores/realtime'
import { usePondStore } from '@/stores/pond'
import { useUiStore } from '@/stores/ui'
import { aeratorApi, clockApi, electricityApi } from '@/api/farm'
import type { Alert, ElectricityCost } from '@/api/types'
import { alertApi } from '@/api/farm'
import { buildDoOption } from '@/utils/charts'
import { alertTone, clockTime, dateTime, doLevel, doTone, money, num } from '@/utils/format'
import EChart from '@/components/base/EChart.vue'
import AppIcon from '@/components/base/AppIcon.vue'

const realtime = useRealtimeStore()
const pondStore = usePondStore()
const ui = useUiStore()
const { data: live } = storeToRefs(realtime)
const { activePond } = storeToRefs(pondStore)

const showPrediction = ref(true)
const busy = ref(false)
const alerts = ref<Alert[]>([])
const cost = ref<ElectricityCost | null>(null)

const chartOption = computed(() =>
  live.value ? buildDoOption(live.value, { showPrediction: showPrediction.value }) : {},
)

const doState = computed(() => {
  const floor = live.value?.thresholds.safetyFloor ?? 3
  const level = doLevel(live.value?.currentDo, floor)
  return doTone[level]
})

const thresholds = computed(() => live.value?.thresholds ?? { safetyFloor: 3, onThreshold: 4, offThreshold: 6 })
const tempStatus = computed(() => live.value?.temperatureStatus)
const phStatus = computed(() => live.value?.phStatus)

const aeratorText = computed(() => (live.value?.aeratorOn ? '运行中' : '已停机'))
const aeratorTone = computed(() => (live.value?.aeratorOn ? 'success' : 'muted'))
const isPaused = computed(() => live.value?.paused ?? false)
const speed = computed(() => live.value?.speed ?? 1)

async function loadSide() {
  try {
    const [alertPage, costData] = await Promise.all([
      alertApi.list({ size: 5 }),
      electricityApi.cost(pondStore.activeId ?? undefined),
    ])
    alerts.value = alertPage.records
    cost.value = costData
  } catch {
    /* 侧栏信息失败不影响主图 */
  }
}

async function toggleAerator() {
  if (!live.value) return
  busy.value = true
  try {
    await aeratorApi.manual(!live.value.aeratorOn, pondStore.activeId ?? undefined)
    await realtime.refresh(pondStore.activeId)
    ui.success(live.value.aeratorOn ? '增氧机已启动' : '增氧机已停机')
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    busy.value = false
  }
}

async function togglePause() {
  busy.value = true
  try {
    if (isPaused.value) await clockApi.resume(pondStore.activeId ?? undefined)
    else await clockApi.pause(pondStore.activeId ?? undefined)
    await realtime.refresh(pondStore.activeId)
    ui.success(isPaused.value ? '仿真已继续' : '仿真已暂停')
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
  <div v-if="!live" class="card">
    <div class="empty">
      <div class="empty-title">正在连接鱼塘</div>
      <p>仿真引擎每 3 秒回传一次数据，请稍候…</p>
    </div>
  </div>

  <div v-else class="page">
    <div class="grid grid-4">
      <article class="stat">
        <div class="stat-label"><AppIcon name="droplet" :size="13" /> 溶氧</div>
        <div class="stat-value">
          {{ num(live.currentDo) }}<span class="stat-unit">mg/L</span>
        </div>
        <div class="stat-hint">
          <span class="pill" :data-tone="doState.tone"><i class="dot" />{{ doState.text }}</span>
          <span class="mono small">底线 {{ num(thresholds.safetyFloor, 1) }}</span>
        </div>
      </article>

      <article class="stat">
        <div class="stat-label"><AppIcon name="waves" :size="13" /> 水温</div>
        <div class="stat-value">{{ num(live.temperature) }}<span class="stat-unit">℃</span></div>
        <div class="stat-hint">
          <span class="pill" data-tone="info">{{ tempStatus?.statusDesc ?? '—' }}</span>
          <span class="mono small">
            {{ num(tempStatus?.comfortMin, 0) }}–{{ num(tempStatus?.comfortMax, 0) }}℃
          </span>
        </div>
      </article>

      <article class="stat">
        <div class="stat-label"><AppIcon name="sliders" :size="13" /> pH</div>
        <div class="stat-value">{{ num(live.ph) }}</div>
        <div class="stat-hint">
          <span class="pill" :data-tone="phStatus?.statusCode === 'good' ? 'success' : 'warning'">
            {{ phStatus?.statusDesc ?? '—' }}
          </span>
          <span class="mono small">
            {{ num(phStatus?.comfortMin, 1) }}–{{ num(phStatus?.comfortMax, 1) }}
          </span>
        </div>
      </article>

      <article class="stat">
        <div class="stat-label"><AppIcon name="bolt" :size="13" /> 氨氮</div>
        <div class="stat-value">{{ num(live.ammonia, 3) }}<span class="stat-unit">mg/L</span></div>
        <div class="stat-hint">
          <span class="mono small">鱼塘时间 {{ clockTime(live.pondTime) }}</span>
        </div>
      </article>
    </div>

    <div class="split">
      <section class="card">
        <div class="card-head">
          <div class="card-title">
            溶氧趋势
            <span class="tag mono">{{ live.history.length }} 点</span>
          </div>
          <div class="toolbar">
            <button
              class="btn btn-ghost btn-sm"
              :class="{ 'is-on': showPrediction }"
              @click="showPrediction = !showPrediction"
            >
              <AppIcon name="chart" :size="13" /> 预测
            </button>
            <div class="chart-legend">
              <span><i style="background: var(--chart-history)" />实测</span>
              <span v-if="showPrediction"><i style="background: var(--chart-prediction)" />预测</span>
              <span><i style="background: var(--aerator-band); border: 1px solid var(--border)" />增氧时段</span>
            </div>
          </div>
        </div>
        <div class="card-body">
          <EChart :option="chartOption" height="340px" />
          <p class="small muted" style="margin-top: 6px">{{ live.predictionNote }}</p>
        </div>
      </section>

      <div class="side">
        <section class="card">
          <div class="card-head">
            <div class="card-title">增氧机</div>
            <span class="pill" :data-tone="aeratorTone"><i class="dot" />{{ aeratorText }}</span>
          </div>
          <div class="card-body">
            <div class="kv">
              <span>开机阈值</span><b class="mono">{{ num(thresholds.onThreshold, 1) }} mg/L</b>
            </div>
            <div class="kv">
              <span>停机阈值</span><b class="mono">{{ num(thresholds.offThreshold, 1) }} mg/L</b>
            </div>
            <div class="kv">
              <span>安全底线</span><b class="mono">{{ num(thresholds.safetyFloor, 1) }} mg/L</b>
            </div>
            <div class="divider" style="margin: 12px 0" />
            <div class="row" style="gap: 8px">
              <button class="btn grow" :disabled="busy" @click="toggleAerator">
                <AppIcon :name="live.aeratorOn ? 'pause' : 'play'" :size="13" />
                {{ live.aeratorOn ? '手动停机' : '手动增氧' }}
              </button>
              <button class="btn" :disabled="busy" @click="togglePause">
                {{ isPaused ? '继续' : '暂停' }}
              </button>
            </div>
            <div class="row" style="margin-top: 10px; gap: 6px">
              <span class="small muted">倍速</span>
              <button
                v-for="s in [1, 2, 4, 8]"
                :key="s"
                class="btn btn-sm"
                :class="{ 'btn-primary': speed === s }"
                @click="setSpeed(s)"
              >
                ×{{ s }}
              </button>
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-head">
            <div class="card-title">今日电费</div>
            <span class="pill" data-tone="info">{{ cost?.currentPeriodDesc ?? '—' }}</span>
          </div>
          <div class="card-body">
            <div class="stat-value" style="font-size: 22px">{{ money(cost?.today.cost) }}</div>
            <div class="kv" style="margin-top: 10px">
              <span>用电量</span><b class="mono">{{ num(cost?.today.energyKwh) }} kWh</b>
            </div>
            <div class="kv">
              <span>运行时长</span><b class="mono">{{ Math.round((cost?.today.runtimeMinutes ?? 0) / 60) }} h</b>
            </div>
            <div class="kv">
              <span>当前电价</span><b class="mono">{{ num(cost?.currentPrice, 3) }} 元</b>
            </div>
          </div>
        </section>
      </div>
    </div>

    <div class="split-2">
      <section class="card">
        <div class="card-head">
          <div class="card-title">最近告警</div>
          <router-link to="/alerts" class="btn btn-ghost btn-sm">全部</router-link>
        </div>
        <div class="card-body flush">
          <div v-if="!alerts.length" class="empty">当前没有告警</div>
          <ul v-else class="alert-list">
            <li v-for="alert in alerts" :key="alert.id">
              <span class="pill" :data-tone="alertTone(alert.level)">
                {{ alert.levelDesc }}
              </span>
              <div class="grow">
                <div class="truncate">{{ alert.message }}</div>
                <div class="small muted mono">{{ dateTime(alert.pondTime) }}</div>
              </div>
              <span class="tag">{{ alert.statusDesc }}</span>
            </li>
          </ul>
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <div class="card-title">塘口信息</div>
          <span class="tag">{{ activePond?.lifecycleDesc ?? '—' }}</span>
        </div>
        <div class="card-body">
          <div class="kv"><span>位置</span><b>{{ activePond?.addressRegion || '未填写' }}</b></div>
          <div class="kv"><span>面积</span><b class="mono">{{ activePond?.areaMu ?? '—' }} 亩</b></div>
          <div class="kv"><span>水深</span><b class="mono">{{ activePond?.avgDepth ?? '—' }} m</b></div>
          <div class="kv"><span>品种</span><b>{{ activePond?.species || '未填写' }}</b></div>
          <div class="kv"><span>模式</span><b>{{ activePond?.cultureMode || '未填写' }}</b></div>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.split {
  display: grid;
  grid-template-columns: minmax(0, 2.1fr) minmax(0, 1fr);
  gap: 16px;
}

.split-2 {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
  gap: 16px;
}

.side {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.kv {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 4px 0;
  font-size: 13px;
}

.kv span {
  color: var(--muted);
}

.kv b {
  font-weight: 500;
}

.btn.is-on {
  color: var(--primary-strong);
  background: var(--primary-soft);
  border-color: var(--primary-soft);
}

.alert-list li {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 20px;
  border-bottom: 1px solid var(--border);
  font-size: 13px;
}

.alert-list li:last-child {
  border-bottom: none;
}

@media (max-width: 1080px) {
  .split,
  .split-2 {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { usePondStore } from '@/stores/pond'
import { useRealtimeStore } from '@/stores/realtime'
import { useUiStore } from '@/stores/ui'
import { aeratorApi } from '@/api/farm'
import type { AeratorStrategy } from '@/api/types'
import { clockTime, num } from '@/utils/format'
import AppIcon from '@/components/base/AppIcon.vue'

const pondStore = usePondStore()
const realtime = useRealtimeStore()
const ui = useUiStore()
const { data: live } = storeToRefs(realtime)

const loading = ref(false)
const saving = ref(false)
const busy = ref(false)
const strategy = ref<AeratorStrategy | null>(null)

const form = reactive({
  mode: 'auto' as 'auto' | 'manual',
  onThreshold: 4,
  offThreshold: 6,
  safetyFloor: 3,
  predictMinutes: 30,
  manualOn: false,
})

const distance = computed(() => {
  if (!live.value) return null
  const gap = live.value.currentDo - form.onThreshold
  return Number.isFinite(gap) ? gap : null
})

function fill(data: AeratorStrategy) {
  strategy.value = data
  form.mode = (data.mode as 'auto' | 'manual') ?? 'auto'
  form.onThreshold = Number(data.onThreshold ?? 4)
  form.offThreshold = Number(data.offThreshold ?? 6)
  form.safetyFloor = Number(data.safetyFloor ?? 3)
  form.predictMinutes = Number(data.predictMinutes ?? 30)
  form.manualOn = Boolean(data.manualOn)
}

async function load() {
  loading.value = true
  try {
    fill(await aeratorApi.strategy(pondStore.activeId ?? undefined))
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    loading.value = false
  }
}

async function save() {
  saving.value = true
  try {
    const result = await aeratorApi.updateStrategy(
      {
        mode: form.mode,
        onThreshold: form.onThreshold,
        offThreshold: form.offThreshold,
        safetyFloor: form.safetyFloor,
        predictMinutes: form.predictMinutes,
        manualOn: form.manualOn,
      },
      pondStore.activeId ?? undefined,
    )
    fill(result)
    await realtime.refresh(pondStore.activeId)
    ui.success('增氧策略已保存')
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    saving.value = false
  }
}

async function toggleManual() {
  busy.value = true
  try {
    await aeratorApi.manual(!live.value?.aeratorOn, pondStore.activeId ?? undefined)
    await Promise.all([load(), realtime.refresh(pondStore.activeId)])
    ui.success(live.value?.aeratorOn ? '增氧机已启动' : '增氧机已停机')
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    busy.value = false
  }
}

onMounted(load)
</script>

<template>
  <div v-if="loading" class="card"><div class="empty">加载策略…</div></div>

  <div v-else class="split">
    <section class="card">
      <div class="card-head">
        <div class="card-title">当前状态</div>
        <span class="pill" :data-tone="live?.aeratorOn ? 'success' : 'muted'">
          <i class="dot" :class="{ 'is-live': live?.aeratorOn }" />
          {{ live?.aeratorOn ? '运行中' : '已停机' }}
        </span>
      </div>
      <div class="card-body">
        <div class="stat-value" style="font-size: 30px">
          {{ num(live?.currentDo) }}<span class="stat-unit">mg/L 当前溶氧</span>
        </div>
        <p class="small muted" style="margin-top: 2px">
          鱼塘时间 <span class="mono">{{ clockTime(live?.pondTime) }}</span>
        </p>

        <div class="divider" style="margin: 16px 0" />

        <div class="kv">
          <span>控制模式</span>
          <b>{{ strategy?.modeDesc ?? (form.mode === 'auto' ? '自动' : '手动') }}</b>
        </div>
        <div class="kv">
          <span>距开机阈值</span>
          <b class="mono">{{ distance === null ? '—' : `${distance >= 0 ? '+' : ''}${num(distance)} mg/L` }}</b>
        </div>

        <button class="btn btn-primary" style="margin-top: 16px; width: 100%" :disabled="busy" @click="toggleManual">
          <AppIcon :name="live?.aeratorOn ? 'pause' : 'play'" :size="13" />
          {{ live?.aeratorOn ? '手动停机' : '手动增氧' }}
        </button>
        <p class="small muted" style="margin-top: 8px">
          手动开关会把策略切到「手动」模式，避免自动逻辑立刻覆盖你的操作。
        </p>
      </div>
    </section>

    <section class="card">
      <div class="card-head">
        <div class="card-title">策略配置</div>
        <span class="pill" data-tone="info">迟滞控制</span>
      </div>
      <div class="card-body">
        <form class="form-grid" @submit.prevent="save">
          <label class="field span-2">
            <span class="field-label">控制模式</span>
            <select v-model="form.mode" class="select">
              <option value="auto">自动：按阈值与预测启停</option>
              <option value="manual">手动：只认手动开关</option>
            </select>
          </label>

          <label class="field">
            <span class="field-label">开机阈值 mg/L</span>
            <input v-model.number="form.onThreshold" class="input mono" type="number" step="0.1" min="0" max="20" />
            <span class="field-hint">溶氧低于此值启动增氧机</span>
          </label>

          <label class="field">
            <span class="field-label">停机阈值 mg/L</span>
            <input v-model.number="form.offThreshold" class="input mono" type="number" step="0.1" min="0" max="20" />
            <span class="field-hint">溶氧高于此值才停机，必须大于开机阈值</span>
          </label>

          <label class="field">
            <span class="field-label">安全底线 mg/L</span>
            <input v-model.number="form.safetyFloor" class="input mono" type="number" step="0.1" min="0" max="20" />
            <span class="field-hint">跌破底线会强制增氧并告警</span>
          </label>

          <label class="field">
            <span class="field-label">提前开机分钟</span>
            <input v-model.number="form.predictMinutes" class="input mono" type="number" step="1" min="0" max="1440" />
            <span class="field-hint">按预测曲线提前启动，最多 1440 分钟</span>
          </label>

          <div class="span-2 row" style="justify-content: flex-end; margin-top: 4px">
            <button class="btn" type="button" @click="load">重置</button>
            <button class="btn btn-primary" type="submit" :disabled="saving">
              <span v-if="saving" class="spinner" /> 保存策略
            </button>
          </div>
        </form>
      </div>
    </section>
  </div>
</template>

<style scoped>
.split {
  display: grid;
  grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.4fr);
  gap: 16px;
}

.kv {
  display: flex;
  justify-content: space-between;
  padding: 4px 0;
  font-size: 13px;
}

.kv span {
  color: var(--muted);
}

.span-2 {
  grid-column: span 2;
}

@media (max-width: 980px) {
  .split {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>

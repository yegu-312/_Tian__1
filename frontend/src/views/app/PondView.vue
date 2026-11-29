<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { usePondStore } from '@/stores/pond'
import { useRealtimeStore } from '@/stores/realtime'
import { useUiStore } from '@/stores/ui'
import { pondApi } from '@/api/farm'
import type { PondConfig } from '@/api/types'
import { num } from '@/utils/format'
import AppIcon from '@/components/base/AppIcon.vue'

const pondStore = usePondStore()
const realtime = useRealtimeStore()
const ui = useUiStore()
const { activeId } = storeToRefs(pondStore)

const loading = ref(false)
const saving = ref(false)
const config = ref<PondConfig | null>(null)

const form = reactive({
  pondName: '',
  temperatureMode: 'diurnal',
  baseTemperature: 24,
  dailyAmplitude: 3,
  doMin: 2,
  doMax: 12,
  produceCoefficient: 1,
  consumeCoefficient: 1,
  aeratorRate: 1.5,
  aeratorPowerKw: 1.5,
})

const dirty = computed(() => {
  const c = config.value
  if (!c) return false
  return (
    form.pondName !== c.pondName ||
    form.temperatureMode !== c.temperatureMode ||
    Number(form.baseTemperature) !== Number(c.baseTemperature) ||
    Number(form.dailyAmplitude) !== Number(c.dailyAmplitude) ||
    Number(form.doMin) !== Number(c.doMin) ||
    Number(form.doMax) !== Number(c.doMax) ||
    Number(form.produceCoefficient) !== Number(c.produceCoefficient) ||
    Number(form.consumeCoefficient) !== Number(c.consumeCoefficient) ||
    Number(form.aeratorRate) !== Number(c.aeratorRate) ||
    Number(form.aeratorPowerKw) !== Number(c.aeratorPowerKw)
  )
})

function fill(data: PondConfig) {
  config.value = data
  form.pondName = data.pondName
  form.temperatureMode = data.temperatureMode ?? 'diurnal'
  form.baseTemperature = Number(data.baseTemperature ?? 24)
  form.dailyAmplitude = Number(data.dailyAmplitude ?? 3)
  form.doMin = Number(data.doMin ?? 2)
  form.doMax = Number(data.doMax ?? 12)
  form.produceCoefficient = Number(data.produceCoefficient ?? 1)
  form.consumeCoefficient = Number(data.consumeCoefficient ?? 1)
  form.aeratorRate = Number(data.aeratorRate ?? 1.5)
  form.aeratorPowerKw = Number(data.aeratorPowerKw ?? 1.5)
}

async function load() {
  if (!activeId.value) return
  loading.value = true
  try {
    fill(await pondApi.config(activeId.value))
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    loading.value = false
  }
}

async function save() {
  const current = config.value
  if (!current || !activeId.value) return
  if (Number(form.doMin) >= Number(form.doMax)) {
    ui.warn('溶氧下限必须小于上限')
    return
  }
  saving.value = true
  try {
    const updated = await pondApi.updateConfig(
      {
        ...current,
        pondName: form.pondName,
        temperatureMode: form.temperatureMode,
        baseTemperature: form.baseTemperature,
        dailyAmplitude: form.dailyAmplitude,
        doMin: form.doMin,
        doMax: form.doMax,
        produceCoefficient: form.produceCoefficient,
        consumeCoefficient: form.consumeCoefficient,
        aeratorRate: form.aeratorRate,
        aeratorPowerKw: form.aeratorPowerKw,
      },
      activeId.value,
    )
    fill(updated)
    await Promise.all([pondStore.load(), realtime.refresh(activeId.value)])
    ui.success('水体参数已保存，仿真将按新参数重算')
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    saving.value = false
  }
}

onMounted(load)
</script>

<template>
  <div v-if="loading && !config" class="card"><div class="empty">加载参数…</div></div>

  <div v-else-if="config" class="split">
    <section class="card">
      <div class="card-head">
        <div class="card-title">水体模型</div>
        <span class="pill" data-tone="info">{{ config.temperatureModeDesc }}</span>
      </div>
      <div class="card-body">
        <form class="form-grid" @submit.prevent="save">
          <label class="field span-2">
            <span class="field-label">鱼塘名称</span>
            <input v-model="form.pondName" class="input" maxlength="64" />
          </label>

          <label class="field span-2">
            <span class="field-label">水温模式</span>
            <select v-model="form.temperatureMode" class="select">
              <option value="diurnal">日内曲线：按昼夜正弦变化</option>
              <option value="fixed">固定值：不随昼夜变化</option>
            </select>
          </label>

          <label class="field">
            <span class="field-label">基准温度 ℃</span>
            <input v-model.number="form.baseTemperature" class="input mono" type="number" step="0.1" min="0" max="45" />
          </label>
          <label class="field">
            <span class="field-label">昼夜振幅 ℃</span>
            <input v-model.number="form.dailyAmplitude" class="input mono" type="number" step="0.1" min="0" max="15" />
          </label>

          <label class="field">
            <span class="field-label">溶氧下限 mg/L</span>
            <input v-model.number="form.doMin" class="input mono" type="number" step="0.1" min="0" />
          </label>
          <label class="field">
            <span class="field-label">溶氧上限 mg/L</span>
            <input v-model.number="form.doMax" class="input mono" type="number" step="0.1" min="0" />
          </label>

          <label class="field">
            <span class="field-label">产氧系数</span>
            <input v-model.number="form.produceCoefficient" class="input mono" type="number" step="0.01" min="0" max="5" />
            <span class="field-hint">藻类光合产氧强度，0 - 5</span>
          </label>
          <label class="field">
            <span class="field-label">耗氧系数</span>
            <input v-model.number="form.consumeCoefficient" class="input mono" type="number" step="0.01" min="0" max="5" />
            <span class="field-hint">鱼类与底泥耗氧强度，0 - 5</span>
          </label>

          <label class="field">
            <span class="field-label">增氧速率 mg/(L·h)</span>
            <input v-model.number="form.aeratorRate" class="input mono" type="number" step="0.1" min="0" max="10" />
          </label>
          <label class="field">
            <span class="field-label">增氧机功率 kW</span>
            <input v-model.number="form.aeratorPowerKw" class="input mono" type="number" step="0.1" min="0.01" max="100" />
            <span class="field-hint">用于电费核算</span>
          </label>

          <div class="span-2 row" style="justify-content: flex-end">
            <button class="btn" type="button" :disabled="!dirty" @click="load">放弃修改</button>
            <button class="btn btn-primary" type="submit" :disabled="saving || !dirty">
              <span v-if="saving" class="spinner" /> 保存参数
            </button>
          </div>
        </form>
      </div>
    </section>

    <section class="card">
      <div class="card-head"><div class="card-title">当前运行值</div></div>
      <div class="card-body">
        <div class="kv"><span>实时溶氧</span><b class="mono">{{ num(realtime.data?.currentDo) }} mg/L</b></div>
        <div class="kv"><span>实时水温</span><b class="mono">{{ num(realtime.data?.temperature) }} ℃</b></div>
        <div class="kv"><span>pH</span><b class="mono">{{ num(realtime.data?.ph) }}</b></div>
        <div class="kv"><span>氨氮</span><b class="mono">{{ num(realtime.data?.ammonia, 3) }} mg/L</b></div>
        <div class="divider" style="margin: 14px 0" />
        <div class="kv"><span>增氧机</span><b>{{ realtime.data?.aeratorOn ? '运行中' : '已停机' }}</b></div>
        <div class="kv"><span>仿真状态</span><b>{{ realtime.data?.paused ? '已暂停' : '运行中' }}</b></div>

        <p class="small muted" style="margin-top: 16px">
          <AppIcon name="sliders" :size="12" /> 参数改动会写回数据库并立即重建该塘的仿真引擎，
          历史采样保持不动。
        </p>
      </div>
    </section>
  </div>
</template>

<style scoped>
.split {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) minmax(0, 0.9fr);
  gap: 16px;
}

.span-2 {
  grid-column: span 2;
}

.kv {
  display: flex;
  justify-content: space-between;
  padding: 5px 0;
  font-size: 13px;
}

.kv span {
  color: var(--muted);
}

@media (max-width: 980px) {
  .split {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { usePondStore } from '@/stores/pond'
import { useUiStore } from '@/stores/ui'
import { electricityApi } from '@/api/farm'
import type { Electricity, ElectricityCost, PricePeriod } from '@/api/types'
import { buildCostOption, buildPriceOption } from '@/utils/charts'
import { duration, money, num } from '@/utils/format'
import EChart from '@/components/base/EChart.vue'
import AppIcon from '@/components/base/AppIcon.vue'

const pondStore = usePondStore()
const ui = useUiStore()
const { activeId } = storeToRefs(pondStore)

const loading = ref(false)
const saving = ref(false)
const data = ref<Electricity | null>(null)
const cost = ref<ElectricityCost | null>(null)
const draft = ref<PricePeriod[]>([])
const costRange = ref<'day' | 'week' | 'month'>('week')

const priceOption = computed(() => (data.value ? buildPriceOption(data.value) : {}))
const costOption = computed(() => {
  if (!cost.value) return {}
  const daily = cost.value.daily ?? []
  if (costRange.value === 'day') return buildCostOption(daily.slice(-1))
  if (costRange.value === 'week') return buildCostOption(daily.slice(-7))
  return buildCostOption(daily)
})

const summaries = computed(() => {
  const c = cost.value
  if (!c) return []
  return [
    { label: '今日', summary: c.today },
    { label: '近 7 天', summary: c.last7Days },
    { label: '近 30 天', summary: c.last30Days },
  ]
})

const validation = computed(() => {
  const list = [...draft.value].sort((a, b) => a.startHour - b.startHour)
  if (!list.length) return '没有时段'
  if (list[0].startHour !== 0) return '必须从 0 点开始'
  if (list[list.length - 1].endHour !== 24) return '必须覆盖到 24 点'
  for (let i = 0; i < list.length; i += 1) {
    if (list[i].endHour <= list[i].startHour) return `${list[i].periodDesc} 的结束时间必须大于开始时间`
    if (i > 0 && list[i].startHour !== list[i - 1].endHour) return '时段之间不能有空档或重叠'
  }
  return ''
})

function fill(electricity: Electricity) {
  data.value = electricity
  draft.value = electricity.periods.map((p) => ({ ...p, price: Number(p.price) }))
}

async function load() {
  loading.value = true
  try {
    if (activeId.value == null) {
      data.value = null
      cost.value = null
      return
    }
    const pondId = activeId.value
    const [electricity, costData] = await Promise.all([
      electricityApi.get(pondId),
      electricityApi.cost(pondId),
    ])
    fill(electricity)
    cost.value = costData
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    loading.value = false
  }
}

async function save() {
  if (validation.value) {
    ui.warn(validation.value)
    return
  }
  saving.value = true
  try {
    const updated = await electricityApi.update(activeId.value!, draft.value)
    fill(updated)
    ui.success('电价时段已保存')
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    saving.value = false
  }
}

watch(activeId, () => void load(), { immediate: true })
</script>

<template>
  <div v-if="loading && !data" class="card"><div class="empty">加载电价…</div></div>

  <div v-else class="page">
    <div class="small muted">
      当前鱼塘：{{ pondStore.activePond?.pondName ?? '—' }}。电量和电费按开关日志、额定功率、档位与分时电价估算，非电表实测。
      <span v-if="cost?.legacyParametersEstimated">历史档位或费率未知，部分区间按首次可用配置估算。</span>
    </div>
    <div class="grid grid-4">
      <article class="stat">
        <div class="stat-label"><AppIcon name="bolt" :size="13" /> 当前时段</div>
        <div class="stat-value" style="font-size: 20px">{{ data?.current.periodDesc ?? '—' }}</div>
        <div class="stat-hint">
          <span class="mono">{{ num(data?.current.price, 3) }} 元/kWh</span>
        </div>
      </article>
      <article v-for="item in summaries" :key="item.label" class="stat">
        <div class="stat-label">{{ item.label }}电费</div>
        <div class="stat-value" style="font-size: 20px">{{ money(item.summary.cost) }}</div>
        <div class="stat-hint">
          <span class="mono small">{{ num(item.summary.energyKwh) }} kWh</span>
          <span class="small muted">{{ duration(item.summary.runtimeMinutes) }}</span>
        </div>
      </article>
    </div>

    <section class="card">
      <div class="card-head">
        <div class="card-title">24 小时电价</div>
        <div class="chart-legend">
          <span><i style="background: var(--price-peak)" />峰</span>
          <span><i style="background: var(--price-flat)" />平</span>
          <span><i style="background: var(--price-valley)" />谷</span>
        </div>
      </div>
      <div class="card-body"><EChart :option="priceOption" height="260px" /></div>
    </section>

    <div class="split">
      <section class="card">
        <div class="card-head">
          <div class="card-title">时段配置</div>
          <button class="btn btn-primary btn-sm" :disabled="saving" @click="save">
            <span v-if="saving" class="spinner" /> 保存
          </button>
        </div>
        <div class="card-body flush">
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>时段</th>
                  <th>开始</th>
                  <th>结束</th>
                  <th>电价 元/kWh</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="period in draft" :key="period.periodType">
                  <td>
                    <span
                      class="pill"
                      :data-tone="period.periodType === 'peak' ? 'danger' : period.periodType === 'valley' ? 'success' : 'warning'"
                    >
                      {{ period.periodDesc }}
                    </span>
                  </td>
                  <td><input v-model.number="period.startHour" class="input mono" type="number" min="0" max="23" style="width: 74px" /></td>
                  <td><input v-model.number="period.endHour" class="input mono" type="number" min="1" max="24" style="width: 74px" /></td>
                  <td><input v-model.number="period.price" class="input mono" type="number" step="0.001" min="0" style="width: 96px" /></td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-if="validation" class="small" style="padding: 10px 16px; color: var(--danger)">{{ validation }}</p>
          <p v-else class="small muted" style="padding: 10px 16px">时段完整覆盖 0 - 24 点，保存后立即生效。</p>
        </div>
      </section>

      <section class="card">
        <div class="card-head">
  <div class="card-title">电费构成</div>
  <div class="row" style="gap: 6px">
    <button class="btn btn-sm" :class="{ 'btn-primary': costRange === 'day' }" @click="costRange = 'day'">今天</button>
    <button class="btn btn-sm" :class="{ 'btn-primary': costRange === 'week' }" @click="costRange = 'week'">一周</button>
    <button class="btn btn-sm" :class="{ 'btn-primary': costRange === 'month' }" @click="costRange = 'month'">一个月</button>
  </div>
</div>
        <div class="card-body"><EChart :option="costOption" height="260px" /></div>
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
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
  gap: 16px;
}

@media (max-width: 1080px) {
  .split {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>

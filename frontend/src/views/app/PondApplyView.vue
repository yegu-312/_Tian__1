<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { usePondStore } from '@/stores/pond'
import { useUiStore } from '@/stores/ui'
import { applyApi } from '@/api/farm'
import type { PondApply } from '@/api/types'
import { dateTime } from '@/utils/format'
import AppIcon from '@/components/base/AppIcon.vue'
import RegionPicker from '@/components/base/RegionPicker.vue'
import ApplyDetailDrawer from '@/components/base/ApplyDetailDrawer.vue'

const pondStore = usePondStore()
const ui = useUiStore()
const { activePond } = storeToRefs(pondStore)

const submitting = ref(false)
const disposing = ref(false)
const applies = ref<PondApply[]>([])
const selectedApply = ref<PondApply | null>(null)
const disposeReason = ref('')

const form = reactive({
  pondName: '',
  addressRegion: '',
  addressDetail: '',
  areaMu: '' as string | number,
  avgDepth: '' as string | number,
  cultureMode: '土塘',
  waterSource: '河水',
  species: '',
  fryCount: '' as string | number,
  stockingDate: '',
  reason: '',
  temperatureMode: 'diurnal',
  baseTemperature: 24,
  dailyAmplitude: 4,
  doMin: 2,
  doMax: 12,
  produceCoefficient: 1,
  consumeCoefficient: 1,
  aeratorRate: 1.5,
  aeratorPowerKw: 1.5,
})

const modes = ['土塘', '高位池', '工厂化', '网箱']
const sources = ['河水', '水库', '井水', '自来水', '混合']

function optionalNumber(value: string | number) {
  return value === '' || value === null ? null : Number(value)
}

async function loadMine() {
  try {
    applies.value = await applyApi.mine()
  } catch {
    applies.value = []
  }
}

async function submit() {
  if (!form.pondName.trim()) {
    ui.warn('请填写鱼塘名称')
    return
  }
  if (!form.addressRegion.trim()) {
    ui.warn('请选择完整的省、市、区县')
    return
  }
  submitting.value = true
  try {
    await applyApi.create({
      pondName: form.pondName.trim(),
      temperatureMode: form.temperatureMode,
      baseTemperature: form.baseTemperature,
      dailyAmplitude: form.dailyAmplitude,
      doMin: form.doMin,
      doMax: form.doMax,
      produceCoefficient: form.produceCoefficient,
      consumeCoefficient: form.consumeCoefficient,
      aeratorRate: form.aeratorRate,
      aeratorPowerKw: form.aeratorPowerKw,
      addressRegion: form.addressRegion || null,
      addressDetail: form.addressDetail || null,
      areaMu: optionalNumber(form.areaMu),
      avgDepth: optionalNumber(form.avgDepth),
      cultureMode: form.cultureMode || null,
      waterSource: form.waterSource || null,
      species: form.species || null,
      fryCount: optionalNumber(form.fryCount),
      stockingDate: form.stockingDate || null,
      reason: form.reason || undefined,
    })
    form.pondName = ''
    form.reason = ''
    await loadMine()
    ui.success('申请已提交，等待管理员审批')
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    submitting.value = false
  }
}

async function dispose() {
  if (!activePond.value) return
  if (!disposeReason.value.trim()) {
    ui.warn('请填写弃置原因')
    return
  }
  disposing.value = true
  try {
    await applyApi.dispose(activePond.value.id, disposeReason.value.trim())
    disposeReason.value = ''
    await Promise.all([loadMine(), pondStore.load()])
    ui.success('处置申请已提交')
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    disposing.value = false
  }
}

onMounted(loadMine)
</script>

<template>
  <div class="split">
    <section class="card">
      <div class="card-head">
        <div class="card-title">新建塘口申请</div>
        <span class="pill" data-tone="info">需管理员审批</span>
      </div>
      <div class="card-body">
        <form class="form-grid" @submit.prevent="submit">
          <label class="field span-2">
            <span class="field-label">鱼塘名称</span>
            <input v-model="form.pondName" class="input" maxlength="64" placeholder="如 四号塘 · 草鱼主养" />
          </label>

          <label class="field">
            <span class="field-label">省市区</span>
            <RegionPicker v-model="form.addressRegion" default-province="江西省" />
          </label>
          <label class="field">
            <span class="field-label">详细地址</span>
            <input v-model="form.addressDetail" class="input" maxlength="128" />
          </label>

          <label class="field">
            <span class="field-label">面积（亩）</span>
            <input v-model="form.areaMu" class="input mono" type="number" step="0.01" min="0" />
          </label>
          <label class="field">
            <span class="field-label">平均水深（米）</span>
            <input v-model="form.avgDepth" class="input mono" type="number" step="0.1" min="0" />
          </label>

          <label class="field">
            <span class="field-label">养殖模式</span>
            <select v-model="form.cultureMode" class="select">
              <option v-for="mode in modes" :key="mode" :value="mode">{{ mode }}</option>
            </select>
          </label>
          <label class="field">
            <span class="field-label">水源</span>
            <select v-model="form.waterSource" class="select">
              <option v-for="source in sources" :key="source" :value="source">{{ source }}</option>
            </select>
          </label>

          <label class="field">
            <span class="field-label">养殖品种</span>
            <input v-model="form.species" class="input" maxlength="32" />
          </label>
          <label class="field">
            <span class="field-label">放养数量（尾）</span>
            <input v-model="form.fryCount" class="input mono" type="number" min="0" />
          </label>

          <label class="field">
            <span class="field-label">放养日期</span>
            <input v-model="form.stockingDate" class="input mono" type="date" />
          </label>
          <label class="field">
            <span class="field-label">基准水温 ℃</span>
            <input v-model.number="form.baseTemperature" class="input mono" type="number" step="0.1" min="0" max="45" />
          </label>

          <label class="field span-2">
            <span class="field-label">申请说明</span>
            <textarea v-model="form.reason" class="textarea" maxlength="200" placeholder="为什么需要新建这口塘（选填，200 字内）" />
          </label>

          <div class="span-2 row" style="justify-content: flex-end">
            <button class="btn btn-primary" type="submit" :disabled="submitting">
              <span v-if="submitting" class="spinner" /> 提交申请
            </button>
          </div>
        </form>

        <p class="small muted" style="margin-top: 10px">
          <AppIcon name="bell" :size="12" />
          申请会同时带上水体参数（产氧/耗氧系数、增氧速率等），审批通过后按这套参数建档。
        </p>
      </div>
    </section>

    <div class="side">
      <section class="card">
        <div class="card-head">
          <div class="card-title">我的申请</div>
          <span class="tag">{{ applies.length }}</span>
        </div>
        <div class="card-body flush">
          <div v-if="!applies.length" class="empty">还没有提交过申请</div>
          <ul v-else class="apply-list">
            <li
              v-for="item in applies"
              :key="item.id"
              class="apply-row"
              title="点击查看申请详情"
              @click="selectedApply = item"
            >
              <div class="row between">
                <strong>{{ item.pondName || `鱼塘 #${item.pondId}` }}</strong>
                <span
                  class="pill"
                  :data-tone="item.status === 'approved' ? 'success' : item.status === 'rejected' ? 'danger' : 'warning'"
                >
                  {{ item.statusDesc }}
                </span>
              </div>
              <div class="small muted">
                {{ item.applyTypeDesc }} · {{ dateTime(item.applyTime) }}
              </div>
              <div v-if="item.reviewNote" class="small" style="margin-top: 4px">
                审批意见：{{ item.reviewNote }}
              </div>
            </li>
          </ul>
        </div>
      </section>

      <section class="card">
        <div class="card-head"><div class="card-title">申请处置当前塘</div></div>
        <div class="card-body">
          <p class="small muted" style="margin-bottom: 10px">
            处置后「{{ activePond?.pondName ?? '当前塘' }}」会进入待审批状态，审批通过后关闭。
          </p>
          <textarea v-model="disposeReason" class="textarea" maxlength="200" placeholder="弃置原因（必填）" />
          <button class="btn btn-danger" style="margin-top: 10px; width: 100%" :disabled="disposing" @click="dispose">
            提交处置申请
          </button>
        </div>
      </section>
    </div>
  </div>

  <ApplyDetailDrawer :apply="selectedApply" @close="selectedApply = null" />
</template>

<style scoped>
.apply-row {
  cursor: pointer;
}

.apply-row:hover {
  background: var(--surface-2, #f6fafb);
}

.split {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
  gap: 16px;
}

.side {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.span-2 {
  grid-column: span 2;
}

.apply-list li {
  padding: 12px 20px;
  border-bottom: 1px solid var(--border);
}

.apply-list li:last-child {
  border-bottom: none;
}

@media (max-width: 1080px) {
  .split {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>

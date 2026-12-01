<script setup lang="ts">
/* ==== AquaGuard · 塘口档案抽屉 ====
 * 从鱼塘管理页点击某口塘时弹出，取代独立的"塘口档案"页面。
 */
import { computed, reactive, ref, watch } from 'vue'
import { usePondStore } from '@/stores/pond'
import { useUiStore } from '@/stores/ui'
import { pondApi } from '@/api/farm'
import type { PondConfig } from '@/api/types'
import AppIcon from '@/components/base/AppIcon.vue'

const props = defineProps<{ pondId: number | null }>()
const emit = defineEmits<{ 'update:pondId': [value: number | null] }>()

const pondStore = usePondStore()
const ui = useUiStore()

const loading = ref(false)
const saving = ref(false)
const config = ref<PondConfig | null>(null)

const pond = computed(() =>
  pondStore.ponds.find((p) => p.id === props.pondId) ?? null,
)

const form = reactive({
  addressRegion: '',
  addressDetail: '',
  areaMu: '' as string | number,
  avgDepth: '' as string | number,
  cultureMode: '',
  waterSource: '',
  manager: '',
  species: '',
  frySource: '',
  fryCount: '' as string | number,
  stockingDate: '',
  status: '在养',
})

const cultureModes = ['土塘', '高位池', '工厂化', '网箱']
const waterSources = ['河水', '水库', '井水', '自来水', '混合']

const readonly = computed(() => {
  const lifecycle = pond.value?.lifecycle
  return lifecycle === 'closed' || lifecycle === 'dispose_pending'
})

function fill(data: PondConfig) {
  config.value = data
  form.addressRegion = data.addressRegion ?? ''
  form.addressDetail = data.addressDetail ?? ''
  form.areaMu = data.areaMu ?? ''
  form.avgDepth = data.avgDepth ?? ''
  form.cultureMode = data.cultureMode ?? ''
  form.waterSource = data.waterSource ?? ''
  form.manager = data.manager ?? ''
  form.species = data.species ?? ''
  form.frySource = data.frySource ?? ''
  form.fryCount = data.fryCount ?? ''
  form.stockingDate = data.stockingDate ?? ''
  form.status = data.status ?? '在养'
}

async function load() {
  if (!props.pondId) return
  loading.value = true
  try {
    fill(await pondApi.config(props.pondId))
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    loading.value = false
  }
}

function optionalNumber(value: string | number) {
  return value === '' || value === null ? null : Number(value)
}

async function save() {
  const current = config.value
  if (!current || !props.pondId) return
  saving.value = true
  try {
    const updated = await pondApi.updateConfig(
      {
        ...current,
        addressRegion: form.addressRegion || null,
        addressDetail: form.addressDetail || null,
        areaMu: optionalNumber(form.areaMu),
        avgDepth: optionalNumber(form.avgDepth),
        cultureMode: form.cultureMode || null,
        waterSource: form.waterSource || null,
        manager: form.manager || null,
        species: form.species || null,
        frySource: form.frySource || null,
        fryCount: optionalNumber(form.fryCount),
        stockingDate: form.stockingDate || null,
        status: form.status,
      },
      props.pondId,
    )
    fill(updated)
    await pondStore.load()
    ui.success('塘口档案已保存')
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    saving.value = false
  }
}

function close() {
  emit('update:pondId', null)
}

watch(() => props.pondId, (id) => {
  if (id) load()
  else {
    config.value = null
  }
}, { immediate: true })
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="pondId" class="drawer-mask" @click.self="close">
        <aside class="profile-drawer" role="dialog" aria-label="塘口档案">
          <div class="drawer-head">
            <div class="grow">
              <div class="drawer-name">{{ pond?.pondName || '塘口档案' }}</div>
              <div class="drawer-role">
                <span class="pill" :data-tone="readonly ? 'warning' : 'success'">
                  {{ pond?.lifecycleDesc ?? '在养' }}
                </span>
              </div>
            </div>
            <button class="btn btn-ghost btn-sm" title="关闭" @click="close">
              <AppIcon name="close" :size="16" />
            </button>
          </div>

          <div v-if="loading && !config" class="drawer-body">
            <div class="empty">加载档案…</div>
          </div>

          <div v-else-if="config" class="drawer-body">
            <p class="small muted" style="margin-bottom: 16px">这些信息只用于建档与展示，不影响水体模型计算。</p>

            <form class="form-grid" @submit.prevent="save">
              <label class="field">
                <span class="field-label">省市区</span>
                <input v-model="form.addressRegion" class="input" maxlength="64" placeholder="如 江西省南昌市新建区" :disabled="readonly" />
              </label>
              <label class="field">
                <span class="field-label">详细地址</span>
                <input v-model="form.addressDetail" class="input" maxlength="128" placeholder="村组、道路等" :disabled="readonly" />
              </label>
              <label class="field">
                <span class="field-label">水面面积（亩）</span>
                <input v-model="form.areaMu" class="input mono" type="number" step="0.01" min="0" :disabled="readonly" />
              </label>
              <label class="field">
                <span class="field-label">平均水深（米）</span>
                <input v-model="form.avgDepth" class="input mono" type="number" step="0.1" min="0" :disabled="readonly" />
              </label>
              <label class="field">
                <span class="field-label">养殖模式</span>
                <select v-model="form.cultureMode" class="select" :disabled="readonly">
                  <option value="">未填写</option>
                  <option v-for="mode in cultureModes" :key="mode" :value="mode">{{ mode }}</option>
                </select>
              </label>
              <label class="field">
                <span class="field-label">水源</span>
                <select v-model="form.waterSource" class="select" :disabled="readonly">
                  <option value="">未填写</option>
                  <option v-for="source in waterSources" :key="source" :value="source">{{ source }}</option>
                </select>
              </label>
              <label class="field">
                <span class="field-label">责任人</span>
                <input v-model="form.manager" class="input" maxlength="32" :disabled="readonly" />
              </label>
              <label class="field">
                <span class="field-label">养殖品种</span>
                <input v-model="form.species" class="input" maxlength="32" placeholder="如 草鱼、鲫鱼" :disabled="readonly" />
              </label>
              <label class="field">
                <span class="field-label">苗种来源</span>
                <input v-model="form.frySource" class="input" maxlength="64" :disabled="readonly" />
              </label>
              <label class="field">
                <span class="field-label">放养数量（尾）</span>
                <input v-model="form.fryCount" class="input mono" type="number" step="1" min="0" :disabled="readonly" />
              </label>
              <label class="field">
                <span class="field-label">放养日期</span>
                <input v-model="form.stockingDate" class="input mono" type="date" :disabled="readonly" />
              </label>
              <label class="field">
                <span class="field-label">状态</span>
                <select v-model="form.status" class="select" :disabled="readonly">
                  <option value="在养">在养</option>
                  <option value="停养">停养</option>
                </select>
              </label>

              <div class="span-2 row" style="justify-content: flex-end">
                <button class="btn" type="button" @click="load">放弃修改</button>
                <button class="btn btn-primary" type="submit" :disabled="saving || readonly">
                  <span v-if="saving" class="spinner" /> 保存档案
                </button>
              </div>
            </form>

            <p v-if="readonly" class="small" style="margin-top: 12px; color: var(--warning)">
              <AppIcon name="bell" :size="12" /> 该塘处于{{ pond?.lifecycleDesc }}状态，档案已锁定。
            </p>
          </div>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.drawer-mask {
  position: fixed;
  inset: 0;
  z-index: 200;
  background: rgba(15, 43, 50, 0.32);
  display: flex;
  justify-content: flex-end;
}

.profile-drawer {
  width: 480px;
  max-width: 92vw;
  height: 100%;
  background: var(--surface, #fff);
  box-shadow: -12px 0 40px rgba(0, 0, 0, 0.12);
  display: flex;
  flex-direction: column;
}

.drawer-head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 18px 20px 14px;
  border-bottom: 1px solid var(--border, #e3eaec);
}

.drawer-name {
  font-size: 15px;
  font-weight: 600;
  color: var(--ink, #0f2b32);
}

.drawer-role {
  margin-top: 4px;
}

.drawer-body {
  flex: 1;
  padding: 18px 20px;
  overflow-y: auto;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.span-2 {
  grid-column: span 2;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.18s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>

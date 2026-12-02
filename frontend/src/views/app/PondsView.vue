<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { usePondStore } from '@/stores/pond'
import { useUiStore } from '@/stores/ui'
import { monitorApi, applyApi } from '@/api/farm'
import { http } from '@/api/client'
import type { UserProfile } from '@/api/types'
import type { PondRealtime } from '@/api/types'
import { buildDoOption } from '@/utils/charts'
import { clockTime, doLevel, doTone, num } from '@/utils/format'
import EChart from '@/components/base/EChart.vue'
import AppIcon from '@/components/base/AppIcon.vue'
import PondProfileDrawer from '@/components/base/PondProfileDrawer.vue'

const pondStore = usePondStore()
const ui = useUiStore()
const profilePondId = ref<number | null>(null)
const { ponds, activeId, compareId } = storeToRefs(pondStore)

const newName = ref('')
const creating = ref(false)
const compareData = ref<PondRealtime[]>([])
const compareLoading = ref(false)

const compareOptions = computed(() => ponds.value.filter((p) => p.id !== activeId.value))

const compareCharts = computed(() =>
  compareData.value.map((item) => ({
    id: item.pondId,
    name: item.pondName,
    option: buildDoOption(item.realtime, { showPrediction: false }),
  })),
)

async function create() {
  const name = newName.value.trim()
  if (!name) {
    ui.warn('请填写鱼塘名称')
    return
  }
  creating.value = true
  try {
    await pondStore.create(name)
    newName.value = ''
    ui.success('鱼塘已创建')
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    creating.value = false
  }
}

/* ---------------- 删除申请：理由 → 身份核验 → 提交管理端 ---------------- */
const deleteTarget = ref<{ id: number; name: string } | null>(null)
const deleteStep = ref<1 | 2>(1)
const deleteReason = ref('')
const deleteIdCard = ref('')
const deleteBusy = ref(false)
const deleteError = ref('')
const idCardMasked = ref('')

async function openDelete(id: number, name: string) {
  deleteTarget.value = { id, name }
  deleteStep.value = 1
  deleteReason.value = ''
  deleteIdCard.value = ''
  deleteError.value = ''
  deleteBusy.value = false
  idCardMasked.value = ''
  try {
    const profile = await http.get<UserProfile>('/auth/profile')
    idCardMasked.value = profile.idCardMasked ?? ''
  } catch {
    /* 拿不到脱敏号也不影响流程 */
  }
}

function closeDelete() {
  deleteTarget.value = null
}

function deleteNext() {
  deleteError.value = ''
  if (!deleteReason.value.trim()) {
    deleteError.value = '请填写删除理由'
    return
  }
  deleteStep.value = 2
}

async function deleteSubmit() {
  if (!deleteTarget.value) return
  deleteError.value = ''
  const idCard = deleteIdCard.value.trim()
  if (!idCard) {
    deleteError.value = '请输入身份证号进行身份核验'
    return
  }
  if (!/^\d{6}$/.test(idCard) && !/^\d{17}[\dXx]$/.test(idCard)) {
    deleteError.value = '请输入完整 18 位身份证号，或后 6 位'
    return
  }
  deleteBusy.value = true
  try {
    await applyApi.applyDelete(deleteTarget.value.id, deleteReason.value.trim(), idCard)
    ui.success('身份核验通过，删除申请已提交管理端')
    closeDelete()
    await pondStore.load()
  } catch (e) {
    deleteError.value = (e as Error).message
  } finally {
    deleteBusy.value = false
  }
}

async function loadCompare() {
  const ids = [activeId.value, compareId.value].filter((id): id is number => Boolean(id))
  if (ids.length < 2) {
    compareData.value = []
    return
  }
  compareLoading.value = true
  try {
    compareData.value = await monitorApi.compare(ids, { historyLimit: 120 })
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    compareLoading.value = false
  }
}

watch([activeId, compareId], loadCompare)
onMounted(loadCompare)

/* 只有"在养"的塘口才有实时数据；已弃置/审核中的列显示占位，不算危险 */
function isRunning(pond: { lifecycle?: string | null }) {
  return pond.lifecycle === 'active'
}

function levelOf(value: number) {
  return doTone[doLevel(value)]
}
</script>

<template>
  <div class="page">
    <section class="card">
      <div class="card-head">
        <div class="card-title">全部鱼塘 <span class="tag">{{ ponds.length }}</span></div>
        <div class="row">
          <input v-model="newName" class="input" placeholder="新鱼塘名称" style="width: 200px" @keyup.enter="create" />
          <button class="btn btn-primary" :disabled="creating" @click="create">
            <AppIcon name="plus" :size="13" /> 新建
          </button>
        </div>
      </div>
      <div class="card-body flush">
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>鱼塘</th>
                <th>溶氧</th>
                <th>水温</th>
                <th>鱼塘时间</th>
                <th>状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="pond in ponds" :key="pond.id">
                <td>
                  <div class="row" style="gap: 6px">
                    <strong class="pond-link" role="button" tabindex="0" @click="profilePondId = pond.id">{{ pond.pondName }}</strong>
                    <span v-if="pond.id === activeId && isRunning(pond)" class="pill" data-tone="primary">当前</span>
                  </div>
                  <div class="small muted">{{ pond.species || '未填写品种' }} · {{ pond.areaMu ?? '—' }} 亩</div>
                </td>
                <td>
                  <template v-if="isRunning(pond)">
                    <span class="num">{{ num(pond.currentDo) }}</span>
                    <span class="pill" :data-tone="levelOf(pond.currentDo).tone" style="margin-left: 6px">
                      {{ levelOf(pond.currentDo).text }}
                    </span>
                  </template>
                  <span v-else class="muted">—</span>
                </td>
                <td class="num">
                  <span v-if="isRunning(pond)">{{ num(pond.temperature) }} ℃</span>
                  <span v-else class="muted">—</span>
                </td>
                <td class="num">
                  <span v-if="isRunning(pond)">{{ clockTime(pond.pondTime) }}</span>
                  <span v-else class="muted">—</span>
                </td>
                <td>
                  <template v-if="isRunning(pond)">
                    <span class="pill" :data-tone="pond.paused ? 'warning' : 'success'">
                      {{ pond.paused ? '已暂停' : '运行中' }}
                    </span>
                    <div class="small muted">{{ pond.lifecycleDesc }}</div>
                  </template>
                  <template v-else>
                    <span class="pill" data-tone="muted">{{ pond.lifecycleDesc }}</span>
                    <div class="small muted">无实时数据</div>
                  </template>
                </td>
                <td>
                  <div class="row" style="gap: 6px">
                    <button
                      class="btn btn-sm"
                      :disabled="pond.id === activeId || !isRunning(pond)"
                      @click="pondStore.select(pond.id)"
                    >
                      设为当前
                    </button>
                    <button
                      class="btn btn-sm"
                      :disabled="pond.id === activeId || !isRunning(pond)"
                      @click="pondStore.selectCompare(compareId === pond.id ? null : pond.id)"
                    >
                      {{ compareId === pond.id ? '取消对比' : '对比' }}
                    </button>
                    <button class="btn btn-sm btn-danger" @click="openDelete(pond.id, pond.pondName)">删除</button>
                  </div>
                </td>
              </tr>
              <tr v-if="!ponds.length">
                <td colspan="6"><div class="empty">还没有鱼塘，先在上方新建一口</div></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <section v-if="compareId" class="card">
      <div class="card-head">
        <div class="card-title">双塘对比</div>
        <span v-if="compareLoading" class="small muted">加载中…</span>
        <select v-model.number="compareId" class="select" style="width: 200px">
          <option :value="null">结束对比</option>
          <option v-for="pond in compareOptions" :key="pond.id" :value="pond.id">{{ pond.pondName }}</option>
        </select>
      </div>
      <div class="card-body">
        <div class="grid grid-2">
          <div v-for="chart in compareCharts" :key="chart.id">
            <div class="row between" style="margin-bottom: 6px">
              <strong style="font-size: 13px">{{ chart.name }}</strong>
            </div>
            <EChart :option="chart.option" height="240px" />
          </div>
        </div>
        <p v-if="!compareCharts.length && !compareLoading" class="small muted">选择另一口塘开始对比。</p>
      </div>
    </section>
  </div>
  <PondProfileDrawer v-model:pondId="profilePondId" />

  <!-- 删除申请：填理由 → 身份证核验 → 提交管理端 -->
  <Teleport to="body">
    <div v-if="deleteTarget" class="modal-mask" @click.self="closeDelete">
      <div class="modal">
        <div class="modal-head">
          <div>
            <div class="modal-title">申请删除「{{ deleteTarget.name }}」</div>
            <div class="modal-sub">
              第 {{ deleteStep }} / 2 步 · {{ deleteStep === 1 ? '填写删除理由' : '身份核验' }}
            </div>
          </div>
          <button class="btn btn-ghost btn-sm" title="关闭" @click="closeDelete">
            <AppIcon name="close" :size="14" />
          </button>
        </div>

        <template v-if="deleteStep === 1">
          <p class="modal-tip">删除申请需管理员审批，通过后该塘口与其运行记录会一并移除。</p>
          <label class="field-label">删除理由</label>
          <textarea
            v-model="deleteReason"
            class="input modal-textarea"
            maxlength="200"
            placeholder="例如：塘口已填埋复耕 / 转租他人 / 长期闲置"
          />
          <div class="modal-count">{{ deleteReason.length }} / 200</div>
        </template>

        <template v-else>
          <p class="modal-tip">为防止误删，请先核对身份：输入与实名认证一致的身份证号。</p>
          <label class="field-label">身份证号</label>
          <input v-model="deleteIdCard" class="input" maxlength="18" placeholder="完整 18 位，或后 6 位" />
          <p v-if="idCardMasked" class="modal-hint">当前实名信息：{{ idCardMasked }}</p>
        </template>

        <p v-if="deleteError" class="modal-error">{{ deleteError }}</p>

        <div class="modal-foot">
          <button class="btn" @click="deleteStep === 1 ? closeDelete() : (deleteStep = 1)">
            {{ deleteStep === 1 ? '取消' : '上一步' }}
          </button>
          <button v-if="deleteStep === 1" class="btn btn-primary" @click="deleteNext">下一步</button>
          <button v-else class="btn btn-danger" :disabled="deleteBusy" @click="deleteSubmit">
            {{ deleteBusy ? '提交中…' : '核验并提交' }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
/* 删除申请弹窗 */
.modal-mask {
  position: fixed;
  inset: 0;
  background: rgba(13, 43, 49, 0.36);
  display: grid;
  place-items: center;
  z-index: 200;
  padding: 16px;
}

.modal {
  width: 440px;
  max-width: 100%;
  padding: 18px 20px 16px;
  border-radius: var(--radius);
  background: var(--surface);
  border: 1px solid var(--border);
  box-shadow: 0 20px 60px rgba(15, 43, 50, 0.24);
}

.modal-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.modal-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--ink);
}

.modal-sub {
  margin-top: 2px;
  font-size: 11.5px;
  color: var(--muted);
}

.modal-tip {
  margin: 0 0 12px;
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  background: var(--warning-soft);
  color: var(--warning);
  font-size: 12px;
  line-height: 1.55;
}

.modal-textarea {
  min-height: 82px;
  resize: vertical;
  line-height: 1.55;
}

.modal-count {
  margin-top: 4px;
  text-align: right;
  font-size: 11px;
  color: var(--muted);
  font-family: 'JetBrains Mono', monospace;
}

.modal-hint {
  margin: 6px 0 0;
  font-size: 11.5px;
  color: var(--muted);
}

.modal-error {
  margin: 10px 0 0;
  font-size: 12px;
  color: var(--danger);
}

.modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 16px;
}
.pond-link {
  cursor: pointer;
  color: var(--primary, #12657a);
  border-bottom: 1px dashed var(--primary-soft, rgba(18, 101, 122, 0.35));
}

.pond-link:hover {
  color: var(--primary-strong, #0d5263);
}

.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
</style>

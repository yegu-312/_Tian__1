<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { usePondStore } from '@/stores/pond'
import { useUiStore } from '@/stores/ui'
import { monitorApi, applyApi } from '@/api/farm'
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

async function remove(id: number, name: string) {
  // 删除改为提交待审核：填理由 → 管理员审批通过后才真正删除
  const reason = window.prompt(`确定删除「${name}」？请填写删除原因（提交后需管理员审批）：`)
  if (reason === null) return
  if (!reason.trim()) {
    ui.warn('请填写删除原因')
    return
  }
  try {
    await applyApi.applyDelete(id, reason.trim())
    ui.success('删除申请已提交，等待管理员审批')
    await pondStore.load()
  } catch (e) {
    ui.error((e as Error).message)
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
                    <button class="btn btn-sm btn-danger" @click="remove(pond.id, pond.pondName)">删除</button>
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
</template>

<style scoped>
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

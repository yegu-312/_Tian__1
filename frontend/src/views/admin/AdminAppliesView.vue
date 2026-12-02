<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useUiStore } from '@/stores/ui'
import { adminApi } from '@/api/admin'
import AdminPondDetail from '@/components/admin/AdminPondDetail.vue'
import type { PageResult, PondApply } from '@/api/types'
import { dateTime, num } from '@/utils/format'
import RegionFilter from '@/components/admin/RegionFilter.vue'

const ui = useUiStore()

const tabs = [
  { value: 'pending', label: '待审批' },
  { value: 'approved', label: '已通过' },
  { value: 'rejected', label: '已驳回' },
  { value: '', label: '全部' },
]

const status = ref('pending')
const applyType = ref('')
const keyword = ref('')
const city = ref('')
const county = ref('')
const page = ref(1)
const size = ref(10)
const loading = ref(false)
const detailApply = ref<PondApply | null>(null)
const data = ref<PageResult<PondApply> | null>(null)

const rows = computed(() => data.value?.records ?? [])
const total = computed(() => data.value?.total ?? 0)
const totalPages = computed(() => data.value?.pages ?? 0)

async function load() {
  loading.value = true
  try {
    data.value = await adminApi.applies({
      page: page.value,
      size: size.value,
      status: status.value || undefined,
      applyType: applyType.value || undefined,
      keyword: keyword.value.trim() || undefined,
      city: city.value || undefined,
      county: county.value || undefined,
    } as Parameters<typeof adminApi.applies>[0])
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    loading.value = false
  }
}

function switchTab(next: string) {
  status.value = next
  page.value = 1
  load()
}

function applyFilter() {
  page.value = 1
  load()
}

function resetFilter() {
  keyword.value = ''
  applyType.value = ''
  city.value = ''
  county.value = ''
  status.value = 'pending'
  page.value = 1
  load()
}

async function approve(item: PondApply) {
  if (!window.confirm(`通过「${item.pondName ?? '鱼塘 #' + item.pondId}」的${item.applyTypeDesc}申请？`)) return
  try {
    await adminApi.approve(item.id)
    ui.success('审批已通过')
    await load()
  } catch (e) {
    ui.error((e as Error).message)
  }
}

async function reject(item: PondApply) {
  const note = window.prompt('驳回原因（会展示给申请人）', '') ?? ''
  try {
    await adminApi.reject(item.id, note)
    ui.success('已驳回')
    await load()
  } catch (e) {
    ui.error((e as Error).message)
  }
}

function go(delta: number) {
  const next = page.value + delta
  if (next < 1 || (totalPages.value && next > totalPages.value)) return
  page.value = next
  load()
}

function changeSize() {
  page.value = 1
  load()
}

onMounted(load)
</script>

<template>
  <div class="toolbar tabs-toolbar">
    <div class="tabs">
      <button
        v-for="tab in tabs"
        :key="tab.value"
        class="tab"
        :class="{ 'is-active': status === tab.value }"
        @click="switchTab(tab.value)"
      >
        {{ tab.label }}
      </button>
    </div>
    <span class="small muted">共 {{ total }} 条</span>
  </div>

  <div class="toolbar filter-toolbar">
    <input
      v-model="keyword"
      class="input search-input"
      placeholder="搜索鱼塘、申请人或说明"
      @keyup.enter="applyFilter"
    />
    <select v-model="applyType" class="select" @change="applyFilter">
      <option value="">全部类型</option>
      <option value="create">建塘申请</option>
      <option value="dispose">弃置申请</option>
    </select>
    <RegionFilter v-model:city="city" v-model:county="county" @change="applyFilter" />
    <button class="btn btn-primary" :disabled="loading" @click="applyFilter">查询</button>
    <button class="btn" :disabled="loading" @click="resetFilter">重置</button>
    <div class="grow" />
    <button class="btn" :disabled="loading" @click="load">刷新</button>
  </div>

  <section class="card">
    <div class="card-body flush">
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>鱼塘</th>
              <th>类型</th>
              <th>申请人</th>
              <th>城市</th>
              <th>县区</th>
              <th>规模 / 品种</th>
              <th>提交时间</th>
              <th>状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in rows" :key="item.id" class="row-link" title="点击查看申请与塘口档案" @click="detailApply = item">
              <td>
                <strong>{{ item.pondName || `鱼塘 #${item.pondId}` }}</strong>
                <div v-if="item.reason" class="small muted reason">{{ item.reason }}</div>
              </td>
              <td><span class="tag">{{ item.applyTypeDesc }}</span></td>
              <td>
                {{ item.applyBy }}
                <div v-if="item.ownerName" class="small muted">{{ item.ownerName }}</div>
              </td>
              <td>{{ item.addressCity || '—' }}</td>
              <td>{{ item.addressCounty || '—' }}</td>
              <td class="small">
                {{ num(item.areaMu, 1) }} 亩
                <div class="muted">{{ item.species || '未填品种' }} / {{ item.cultureMode || '未填模式' }}</div>
              </td>
              <td class="num">{{ dateTime(item.applyTime) }}</td>
              <td>
                <span
                  class="pill"
                  :data-tone="item.status === 'approved' ? 'success' : item.status === 'rejected' ? 'danger' : 'warning'"
                >
                  {{ item.statusDesc }}
                </span>
                <div v-if="item.reviewBy" class="small muted">{{ item.reviewBy }}</div>
              </td>
              <td>
                <div v-if="item.status === 'pending'" class="row" style="gap: 6px">
                  <button class="btn btn-sm btn-primary" @click.stop="approve(item)">通过</button>
                  <button class="btn btn-sm btn-danger" @click.stop="reject(item)">驳回</button>
                </div>
                <span v-else class="small muted">{{ item.reviewNote || '—' }}</span>
              </td>
            </tr>
            <tr v-if="!rows.length">
              <td colspan="9"><div class="empty">{{ loading ? '加载中…' : '没有符合条件的申请' }}</div></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="pager">
        <span class="small muted">共 {{ total }} 条 · 第 {{ page }} / {{ totalPages || 1 }} 页</span>
        <select v-model.number="size" class="select page-size" @change="changeSize">
          <option :value="10">10 条/页</option>
          <option :value="20">20 条/页</option>
          <option :value="50">50 条/页</option>
        </select>
        <button class="btn btn-sm" :disabled="page <= 1 || loading" @click="go(-1)">上一页</button>
        <button class="btn btn-sm" :disabled="!totalPages || page >= totalPages || loading" @click="go(1)">下一页</button>
      </div>
    </div>
  </section>
  <AdminPondDetail
    :pond-id="detailApply?.pondId ?? null"
    :apply="detailApply"
    @update:pond-id="detailApply = null"
  />
</template>

<style scoped>
.row-link {
  cursor: pointer;
}

.row-link:hover {
  background: var(--surface-2, #f6fafb);
}

.tabs-toolbar {
  margin-bottom: 10px;
}

.filter-toolbar {
  flex-wrap: wrap;
  margin-bottom: 14px;
}

.search-input {
  width: 280px;
}

.filter-toolbar .select {
  width: 140px;
  flex: 0 0 140px;
}

.reason {
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pager {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  padding: 12px 16px;
  border-top: 1px solid var(--border);
}

.page-size {
  width: 106px;
}

@media (max-width: 900px) {
  .search-input {
    width: 100%;
  }

  .filter-toolbar .select {
    flex: 1;
    width: auto;
  }

  .pager {
    flex-wrap: wrap;
  }
}
</style>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useUiStore } from '@/stores/ui'
import { adminApi } from '@/api/admin'
import AdminPondDetail from '@/components/admin/AdminPondDetail.vue'
import type { AdminPond, PageResult } from '@/api/types'
import RegionFilter from '@/components/admin/RegionFilter.vue'

const ui = useUiStore()
const loading = ref(false)
const detailId = ref<number | null>(null)
const data = ref<PageResult<AdminPond> | null>(null)
const keyword = ref('')
const city = ref('')
const county = ref('')
const lifecycle = ref('')
const status = ref('')
const page = ref(1)
const size = ref(20)

const rows = computed(() => data.value?.records ?? [])
const total = computed(() => data.value?.total ?? 0)
const totalPages = computed(() => data.value?.pages ?? 0)
const activeOnPage = computed(() => rows.value.filter((pond) => pond.status === '在养').length)

async function load() {
  loading.value = true
  try {
    data.value = await adminApi.ponds({
      page: page.value,
      size: size.value,
      keyword: keyword.value.trim() || undefined,
      city: city.value || undefined,
      county: county.value || undefined,
      lifecycle: lifecycle.value || undefined,
      status: status.value || undefined,
    })
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    loading.value = false
  }
}

function applyFilter() {
  page.value = 1
  load()
}

function resetFilter() {
  keyword.value = ''
  city.value = ''
  county.value = ''
  lifecycle.value = ''
  status.value = ''
  page.value = 1
  load()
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
  <div class="toolbar filter-toolbar">
    <input
      v-model="keyword"
      class="input search-input"
      placeholder="搜索鱼塘、归属人、地址或品种"
      @keyup.enter="applyFilter"
    />
    <RegionFilter
      v-model:city="city"
      v-model:county="county"
      @change="applyFilter"
    />
    <select v-model="lifecycle" class="select" @change="applyFilter">
      <option value="">全部生命周期</option>
      <option value="active">active / 在养</option>
      <option value="draft">draft / 草稿</option>
      <option value="dispose_pending">dispose_pending / 待弃置</option>
      <option value="closed">closed / 已关闭</option>
      <option value="rejected">rejected / 已驳回</option>
    </select>
    <select v-model="status" class="select" @change="applyFilter">
      <option value="">全部状态</option>
      <option value="在养">在养</option>
      <option value="停养">停养</option>
    </select>
    <button class="btn btn-primary" :disabled="loading" @click="applyFilter">查询</button>
    <button class="btn" :disabled="loading" @click="resetFilter">重置</button>
    <div class="grow" />
    <span class="pill" data-tone="success">本页在养 {{ activeOnPage }}</span>
    <span class="pill" data-tone="info">共 {{ total }} 口塘</span>
  </div>

  <section class="card">
    <div class="card-body flush">
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>鱼塘</th>
              <th>城市</th>
              <th>县区</th>
              <th>归属</th>
              <th>面积</th>
              <th>品种</th>
              <th>模式</th>
              <th>状态</th>
              <th>生命周期</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="pond in rows" :key="pond.id" class="row-link" title="点击查看塘口详情" @click="detailId = pond.id">
              <td>
                <strong class="pond-name">{{ pond.pondName }}</strong>
                <div v-if="pond.addressDetail" class="small muted">{{ pond.addressDetail }}</div>
              </td>
              <td>{{ pond.addressCity || '—' }}</td>
              <td>{{ pond.addressCounty || '—' }}</td>
              <td>{{ pond.ownerName || '未归属' }}</td>
              <td class="num">{{ pond.areaMu ?? '—' }} 亩</td>
              <td>{{ pond.species || '—' }}</td>
              <td>{{ pond.cultureMode || '—' }}</td>
              <td>
                <span class="pill" :data-tone="pond.status === '在养' ? 'success' : 'muted'">
                  {{ pond.status || '—' }}
                </span>
              </td>
              <td><span class="tag">{{ pond.lifecycle || '—' }}</span></td>
            </tr>
            <tr v-if="!rows.length">
              <td colspan="9"><div class="empty">{{ loading ? '加载中…' : '没有匹配的鱼塘' }}</div></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="pager">
        <span class="small muted">共 {{ total }} 条 · 第 {{ page }} / {{ totalPages || 1 }} 页</span>
        <select v-model.number="size" class="select page-size" @change="changeSize">
          <option :value="20">20 条/页</option>
          <option :value="50">50 条/页</option>
          <option :value="100">100 条/页</option>
        </select>
        <button class="btn btn-sm" :disabled="page <= 1 || loading" @click="go(-1)">上一页</button>
        <button class="btn btn-sm" :disabled="!totalPages || page >= totalPages || loading" @click="go(1)">下一页</button>
      </div>
    </div>
  </section>
  <AdminPondDetail v-model:pond-id="detailId" />
</template>

<style scoped>
.row-link {
  cursor: pointer;
}

.row-link:hover {
  background: var(--surface-2, #f6fafb);
}

.pond-name {
  color: var(--primary-strong, #08766c);
}

.filter-toolbar {
  flex-wrap: wrap;
}

.search-input {
  width: 280px;
}

.filter-toolbar .select {
  width: 156px;
  flex: 0 0 156px;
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
  width: 112px;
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

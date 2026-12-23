<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useUiStore } from '@/stores/ui'
import { adminApi } from '@/api/admin'
import type { OperationLog, PageResult } from '@/api/types'
import { dateTime } from '@/utils/format'

const ui = useUiStore()
const loading = ref(false)
const page = ref(1)
const size = ref(20)
const keyword = ref('')
const module = ref('')
const action = ref('')
const operator = ref('')
const data = ref<PageResult<OperationLog> | null>(null)

const rows = computed(() => data.value?.records ?? [])
const total = computed(() => data.value?.total ?? 0)
const totalPages = computed(() => data.value?.pages ?? 0)

const modules = [
  ['pond_config', '水体参数'],
  ['aerator', '增氧控制'],
  ['setting', '系统设置'],
  ['clock', '鱼塘时钟'],
  ['alert', '告警中心'],
  ['price', '电价管理'],
  ['water', '换水调水'],
] as const

const actions = [
  ['create', '新增'],
  ['delete', '删除'],
  ['update', '修改配置'],
  ['reset', '重置系统'],
  ['manual_on', '手动开机'],
  ['manual_off', '手动关机'],
  ['pause', '暂停运行'],
  ['resume', '恢复运行'],
  ['speed', '调整倍速'],
  ['set_time', '设置鱼塘时间'],
  ['ack', '确认告警'],
  ['handle_alert', '记录告警处置'],
  ['exchange_water', '换水'],
  ['adjust_water', '调水'],
] as const

async function load() {
  loading.value = true
  try {
    data.value = await adminApi.logs({
      page: page.value,
      size: size.value,
      keyword: keyword.value.trim() || undefined,
      module: module.value || undefined,
      action: action.value || undefined,
      operator: operator.value.trim() || undefined,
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
  module.value = ''
  action.value = ''
  operator.value = ''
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
      placeholder="搜索详情、模块或操作人"
      @keyup.enter="applyFilter"
    />
    <select v-model="module" class="select" @change="applyFilter">
      <option value="">全部模块</option>
      <option v-for="[value, label] in modules" :key="value" :value="value">{{ label }}</option>
    </select>
    <select v-model="action" class="select" @change="applyFilter">
      <option value="">全部动作</option>
      <option v-for="[value, label] in actions" :key="value" :value="value">{{ label }}</option>
    </select>
    <input
      v-model="operator"
      class="input operator-input"
      placeholder="操作人"
      @keyup.enter="applyFilter"
    />
    <button class="btn btn-primary" :disabled="loading" @click="applyFilter">查询</button>
    <button class="btn" :disabled="loading" @click="resetFilter">重置</button>
    <div class="grow" />
    <span class="toolbar-total">共 <b>{{ total }}</b> 条操作记录</span>
  </div>

  <section class="card">
    <div class="card-body flush">
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>时间</th>
              <th>模块</th>
              <th>动作</th>
              <th>详情</th>
              <th>操作人</th>
              <th>鱼塘时间</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="log in rows" :key="log.id">
              <td class="num">{{ dateTime(log.createTime) }}</td>
              <td>{{ log.moduleDesc }}</td>
              <td><span class="tag">{{ log.actionDesc }}</span></td>
              <td style="max-width: 460px">{{ log.detail }}</td>
              <td>{{ log.operator }}</td>
              <td class="num">{{ dateTime(log.pondTime) }}</td>
            </tr>
            <tr v-if="!rows.length">
              <td colspan="6"><div class="empty">{{ loading ? '加载中…' : '暂无记录' }}</div></td>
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
</template>

<style scoped>
.filter-toolbar {
  flex-wrap: wrap;
}

.search-input {
  width: 260px;
}

.operator-input {
  width: 130px;
}

.filter-toolbar .select {
  width: 130px;
  flex: 0 0 130px;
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
  .search-input,
  .operator-input {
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

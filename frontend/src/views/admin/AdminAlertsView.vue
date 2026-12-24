<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useUiStore } from '@/stores/ui'
import { adminApi } from '@/api/admin'
import type { Alert, PageResult } from '@/api/types'
import { alertTone, dateTime } from '@/utils/format'
import { alertMetric } from '@/utils/alertMetric'
import RegionFilter from '@/components/admin/RegionFilter.vue'
import AlertDetailDrawer from '@/components/base/AlertDetailDrawer.vue'

const ui = useUiStore()
const loading = ref(false)
const page = ref(1)
const size = ref(15)
const level = ref('')
const status = ref('')
const keyword = ref('')
const city = ref('')
const county = ref('')
const data = ref<PageResult<Alert> | null>(null)
const selectedAlert = ref<Alert | null>(null)

const rows = computed(() => data.value?.records ?? [])
const total = computed(() => data.value?.total ?? 0)
const totalPages = computed(() => data.value?.pages ?? 0)
const pendingOnPage = computed(() => rows.value.filter((alert) => alert.status === 'pending').length)

async function load() {
  loading.value = true
  try {
    data.value = await adminApi.alerts({
      page: page.value,
      size: size.value,
      level: level.value || undefined,
      status: status.value || undefined,
      keyword: keyword.value.trim() || undefined,
      city: city.value || undefined,
      county: county.value || undefined,
    })
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    loading.value = false
  }
}

async function ack(alert: Alert) {
  try {
    await adminApi.ackAlert(alert.id)
    ui.success('告警已确认')
    await load()
  } catch (e) {
    ui.error((e as Error).message)
  }
}

async function handle(alert: Alert) {
  const note = window.prompt('请填写已采取的措施或核实结果', alert.handlingNote || '')?.trim()
  if (!note) return
  try {
    await adminApi.handleAlert(alert.id, note)
    ui.success('处置记录已保存')
    await load()
  } catch (e) {
    ui.error((e as Error).message)
  }
}

function applyFilter() {
  page.value = 1
  load()
}

function resetFilter() {
  level.value = ''
  status.value = ''
  keyword.value = ''
  city.value = ''
  county.value = ''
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
      placeholder="搜索告警内容、鱼塘或地区"
      @keyup.enter="applyFilter"
    />
    <select v-model="level" class="select" @change="applyFilter">
      <option value="">全部级别</option>
      <option value="urgent">紧急</option>
      <option value="warn">警告</option>
      <option value="info">提示</option>
    </select>
    <select v-model="status" class="select" @change="applyFilter">
      <option value="">全部状态</option>
      <option value="pending">待确认</option>
      <option value="acknowledged">已确认</option>
      <option value="recovered">已恢复</option>
    </select>
    <RegionFilter v-model:city="city" v-model:county="county" @change="applyFilter" />
    <button class="btn btn-primary" :disabled="loading" @click="applyFilter">查询</button>
    <button class="btn" :disabled="loading" @click="resetFilter">重置</button>
    <div class="grow" />
    <span class="toolbar-total">待确认 <b>{{ pendingOnPage }}</b> · 共 <b>{{ total }}</b> 条</span>
  </div>

  <section class="card">
    <div class="card-body flush">
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>级别</th>
              <th>鱼塘 / 地区</th>
              <th>类型</th>
              <th>内容</th>
              <th>指标</th>
              <th>鱼塘时间</th>
              <th>状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="alert in rows"
              :key="alert.id"
              class="row-link"
              title="点击查看告警详情"
              @click="selectedAlert = alert"
            >
              <td>
                <span class="pill" :data-tone="alertTone(alert.level)">
                  {{ alert.levelDesc }}
                </span>
              </td>
              <td>
                <strong>{{ alert.pondName || `#${alert.pondId}` }}</strong>
                <div class="small muted">
                  {{ alert.addressCity || '—' }} · {{ alert.addressCounty || '—' }}
                </div>
              </td>
              <td>{{ alert.alertTypeDesc }}</td>
              <td style="max-width: 320px">{{ alert.message }}</td>
              <td class="metric-cell">
                <div>{{ alertMetric(alert).label }}</div>
                <div class="small muted mono">{{ alertMetric(alert).value }}</div>
              </td>
              <td class="num">{{ dateTime(alert.pondTime) }}</td>
              <td>
                <span class="pill" :data-tone="alert.status === 'pending' ? 'warning' : 'muted'">
                  {{ alert.statusDesc }}
                </span>
                <div v-if="alert.ackBy" class="small muted">确认 · {{ alert.ackBy }}</div>
                <div v-if="alert.handledBy" class="small muted">处置 · {{ alert.handledBy }}</div>
              </td>
              <td>
                <button class="btn btn-sm" :disabled="alert.status !== 'pending'" @click.stop="ack(alert)">确认</button>
                <button class="btn btn-sm" @click.stop="handle(alert)">处置</button>
              </td>
            </tr>
            <tr v-if="!rows.length">
              <td colspan="8"><div class="empty">{{ loading ? '加载中…' : '没有符合条件的告警' }}</div></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="pager">
        <span class="small muted">共 {{ total }} 条 · 第 {{ page }} / {{ totalPages || 1 }} 页</span>
        <select v-model.number="size" class="select page-size" @change="changeSize">
          <option :value="15">15 条/页</option>
          <option :value="30">30 条/页</option>
          <option :value="50">50 条/页</option>
        </select>
        <button class="btn btn-sm" :disabled="page <= 1 || loading" @click="go(-1)">上一页</button>
        <button class="btn btn-sm" :disabled="!totalPages || page >= totalPages || loading" @click="go(1)">下一页</button>
      </div>
    </div>
  </section>

  <AlertDetailDrawer :alert="selectedAlert" @close="selectedAlert = null" />
</template>

<style scoped>
.row-link {
  cursor: pointer;
}

.row-link:hover {
  background: var(--surface-2, #f6fafb);
}

.filter-toolbar {
  flex-wrap: wrap;
}

.search-input {
  width: 280px;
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

.metric-cell {
  white-space: nowrap;
  line-height: 1.5;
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

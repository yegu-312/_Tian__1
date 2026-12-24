<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { usePondStore } from '@/stores/pond'
import { useUiStore } from '@/stores/ui'
import { alertApi } from '@/api/farm'
import type { Alert, PageResult } from '@/api/types'
import { alertTone, dateTime } from '@/utils/format'
import { alertMetric } from '@/utils/alertMetric'
import AppIcon from '@/components/base/AppIcon.vue'
import AlertDetailDrawer from '@/components/base/AlertDetailDrawer.vue'

const pondStore = usePondStore()
const ui = useUiStore()
const { activeId } = storeToRefs(pondStore)

const loading = ref(false)
const page = ref(1)
const size = 20
const level = ref('')
const status = ref('')
const alertType = ref('')
const data = ref<PageResult<Alert> | null>(null)
const selectedAlert = ref<Alert | null>(null)

const rows = computed(() => data.value?.records ?? [])
const totalPages = computed(() => data.value?.pages ?? 0)

const levels = [
  { value: '', label: '全部级别' },
  { value: 'urgent', label: '紧急' },
  { value: 'warn', label: '警告' },
  { value: 'info', label: '提示' },
]

const statuses = [
  { value: '', label: '全部状态' },
  { value: 'pending', label: '待确认' },
  { value: 'acknowledged', label: '已确认' },
  { value: 'recovered', label: '已恢复' },
]

/* 警告类型：按指标大类归并，也支持精确到细分类型 */
const typeGroups = [
  { label: '溶氧', children: [
    { value: 'do_safety_floor', label: '溶氧·跌破安全下限' },
    { value: 'do_on_threshold', label: '溶氧·低于开机阈值' },
  ]},
  { label: '温度', children: [
    { value: 'temperature_high', label: '温度·高于上限' },
    { value: 'temperature_low', label: '温度·低于下限' },
  ]},
  { label: 'pH', children: [
    { value: 'ph_too_high', label: 'pH·高于上限' },
    { value: 'ph_too_low', label: 'pH·低于下限' },
  ]},
  { label: '氨氮', children: [
    { value: 'ammonia_high', label: '氨氮·偏高' },
  ]},
  { label: '安全', children: [
    { value: 'camera_person_detected', label: '摄像头·发现人员待核实' },
    { value: 'intrusion', label: '人员·非工作人员闯入' },
    { value: 'drowning_risk', label: '水域·溺水风险' },
  ]},
]

async function load() {
  loading.value = true
  try {
    data.value = await alertApi.list({
      page: page.value,
      size,
      level: level.value || undefined,
      status: status.value || undefined,
      alertType: resolveTypeParam(),
      pondId: activeId.value ?? undefined,
    })
  } catch (e) {
    ui.error((e as Error).message)
    data.value = null
  } finally {
    loading.value = false
  }
}

/** 类型筛选值：支持大类（如 "溶氧" 展开成多个 code）或细分 code */
function resolveTypeParam(): string | undefined {
  const v = alertType.value
  if (!v) return undefined
  const group = typeGroups.find((g) => g.label === v)
  if (group) return group.children.map((c) => c.value).join(',')
  return v
}

function applyFilter() {
  page.value = 1
  load()
}

async function ack(alert: Alert) {
  try {
    await alertApi.ack(alert.id)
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
    await alertApi.handle(alert.id, note)
    ui.success('处置记录已保存')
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

onMounted(load)
</script>

<template>
  <div class="toolbar" style="margin-bottom: 14px">
    <select v-model="level" class="select" style="width: 130px" @change="applyFilter">
      <option v-for="item in levels" :key="item.value" :value="item.value">{{ item.label }}</option>
    </select>
    <select v-model="status" class="select" style="width: 130px" @change="applyFilter">
      <option v-for="item in statuses" :key="item.value" :value="item.value">{{ item.label }}</option>
    </select>
    <select v-model="alertType" class="select" style="width: 150px" @change="applyFilter">
      <option value="">全部类型</option>
      <optgroup v-for="g in typeGroups" :key="g.label" :label="g.label">
        <option :value="g.label">{{ g.label }}（全部）</option>
        <option v-for="c in g.children" :key="c.value" :value="c.value">{{ c.label }}</option>
      </optgroup>
    </select>
    <span class="small muted">共 {{ data?.total ?? 0 }} 条</span>
    <div class="grow" />
    <button class="btn" :disabled="loading" @click="load">
      <AppIcon name="refresh" :size="13" /> 刷新
    </button>
  </div>

  <section class="card">
    <div class="card-body flush">
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>级别</th>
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
              <td><span class="pill" :data-tone="alertTone(alert.level)">{{ alert.levelDesc }}</span></td>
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
                <div v-if="alert.ackBy" class="small muted">{{ alert.ackBy }}</div>
                <div v-if="alert.handledBy" class="small muted">已处置 · {{ alert.handledBy }}</div>
              </td>
              <td>
                <button class="btn btn-sm" :disabled="alert.status !== 'pending'" @click.stop="ack(alert)">
                  确认
                </button>
                <button class="btn btn-sm" @click.stop="handle(alert)">处置</button>
              </td>
            </tr>
            <tr v-if="!rows.length">
              <td colspan="7"><div class="empty">{{ loading ? '加载中…' : '没有符合条件的告警' }}</div></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="pager">
        <span class="small muted">第 {{ page }} / {{ totalPages || 1 }} 页</span>
        <button class="btn btn-sm" :disabled="page <= 1 || loading" @click="go(-1)">上一页</button>
        <button class="btn btn-sm" :disabled="!totalPages || page >= totalPages || loading" @click="go(1)">
          下一页
        </button>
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

.metric-cell {
  white-space: nowrap;
  line-height: 1.5;
}

.pager {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  padding: 12px 16px;
  border-top: 1px solid var(--border);
}
</style>

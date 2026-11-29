<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useUiStore } from '@/stores/ui'
import { adminApi } from '@/api/admin'
import type { PondApply } from '@/api/types'
import { dateTime, num } from '@/utils/format'

const ui = useUiStore()

const tabs = [
  { value: 'pending', label: '待审批' },
  { value: 'approved', label: '已通过' },
  { value: 'rejected', label: '已驳回' },
  { value: '', label: '全部' },
]

const status = ref('pending')
const page = ref(1)
const size = 10
const loading = ref(false)
const data = ref<{ total: number; pages: number; current: number; records: PondApply[] } | null>(null)

const rows = computed(() => data.value?.records ?? [])
const totalPages = computed(() => data.value?.pages ?? 0)

async function load() {
  loading.value = true
  try {
    data.value = await adminApi.applies({ page: page.value, size, status: status.value || undefined })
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

onMounted(load)
</script>

<template>
  <div class="toolbar" style="margin-bottom: 14px">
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
    <span class="small muted">共 {{ data?.total ?? 0 }} 条</span>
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
              <th>档案摘要</th>
              <th>说明</th>
              <th>提交时间</th>
              <th>状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in rows" :key="item.id">
              <td>
                <strong>{{ item.pondName || `鱼塘 #${item.pondId}` }}</strong>
                <div v-if="item.ownerName" class="small muted">{{ item.ownerName }}</div>
              </td>
              <td><span class="tag">{{ item.applyTypeDesc }}</span></td>
              <td>{{ item.applyBy }}</td>
              <td class="small">
                {{ item.addressRegion || '—' }} · {{ num(item.areaMu, 1) }} 亩
                <div class="muted">{{ item.species || '未填品种' }} / {{ item.cultureMode || '未填模式' }}</div>
              </td>
              <td style="max-width: 240px" class="small">{{ item.reason || '—' }}</td>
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
                  <button class="btn btn-sm btn-primary" @click="approve(item)">通过</button>
                  <button class="btn btn-sm btn-danger" @click="reject(item)">驳回</button>
                </div>
                <span v-else class="small muted">{{ item.reviewNote || '—' }}</span>
              </td>
            </tr>
            <tr v-if="!rows.length">
              <td colspan="8"><div class="empty">{{ loading ? '加载中…' : '没有符合条件的申请' }}</div></td>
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
</template>

<style scoped>
.pager {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  padding: 12px 16px;
  border-top: 1px solid var(--border);
}
</style>

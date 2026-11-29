<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useUiStore } from '@/stores/ui'
import { adminApi } from '@/api/admin'
import type { Alert } from '@/api/types'
import { alertTone, dateTime, num } from '@/utils/format'

const ui = useUiStore()
const loading = ref(false)
const page = ref(1)
const size = 15
const level = ref('')
const status = ref('')
const data = ref<{ total: number; pages: number; records: Alert[] } | null>(null)

const rows = computed(() => data.value?.records ?? [])
const totalPages = computed(() => data.value?.pages ?? 0)

async function load() {
  loading.value = true
  try {
    data.value = await adminApi.alerts({
      page: page.value,
      size,
      level: level.value || undefined,
      status: status.value || undefined,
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

function go(delta: number) {
  const next = page.value + delta
  if (next < 1 || (totalPages.value && next > totalPages.value)) return
  page.value = next
  load()
}

function applyFilter() {
  page.value = 1
  load()
}

onMounted(load)
</script>

<template>
  <div class="toolbar" style="margin-bottom: 14px">
    <select v-model="level" class="select" style="width: 130px" @change="applyFilter">
      <option value="">全部级别</option>
      <option value="urgent">紧急</option>
      <option value="warn">警告</option>
      <option value="info">提示</option>
    </select>
    <select v-model="status" class="select" style="width: 130px" @change="applyFilter">
      <option value="">全部状态</option>
      <option value="pending">待确认</option>
      <option value="acknowledged">已确认</option>
      <option value="recovered">已恢复</option>
    </select>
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
              <th>级别</th>
              <th>鱼塘</th>
              <th>类型</th>
              <th>内容</th>
              <th>溶氧</th>
              <th>鱼塘时间</th>
              <th>状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="alert in rows" :key="alert.id">
              <td>
                <span class="pill" :data-tone="alertTone(alert.level)">
                  {{ alert.levelDesc }}
                </span>
              </td>
              <td>#{{ alert.pondId }}</td>
              <td>{{ alert.alertTypeDesc }}</td>
              <td style="max-width: 340px">{{ alert.message }}</td>
              <td class="num">{{ num(alert.doValue) }}</td>
              <td class="num">{{ dateTime(alert.pondTime) }}</td>
              <td>
                <span class="pill" :data-tone="alert.status === 'pending' ? 'warning' : 'muted'">
                  {{ alert.statusDesc }}
                </span>
              </td>
              <td>
                <button class="btn btn-sm" :disabled="alert.status !== 'pending'" @click="ack(alert)">确认</button>
              </td>
            </tr>
            <tr v-if="!rows.length">
              <td colspan="8"><div class="empty">{{ loading ? '加载中…' : '没有符合条件的告警' }}</div></td>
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

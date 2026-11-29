<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useUiStore } from '@/stores/ui'
import { adminApi } from '@/api/admin'
import type { OperationLog } from '@/api/types'
import { dateTime } from '@/utils/format'

const ui = useUiStore()
const loading = ref(false)
const page = ref(1)
const size = 20
const data = ref<{ total: number; pages: number; records: OperationLog[] } | null>(null)

const rows = computed(() => data.value?.records ?? [])
const totalPages = computed(() => data.value?.pages ?? 0)

async function load() {
  loading.value = true
  try {
    data.value = await adminApi.logs({ page: page.value, size })
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    loading.value = false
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
    <span class="small muted">共 {{ data?.total ?? 0 }} 条操作记录</span>
    <div class="grow" />
    <button class="btn" :disabled="loading" @click="load">刷新</button>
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

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { usePondStore } from '@/stores/pond'
import { useUiStore } from '@/stores/ui'
import { logApi } from '@/api/farm'
import type { AeratorLog, OperationLog, PageResult } from '@/api/types'
import { dateTime, num } from '@/utils/format'
import AppIcon from '@/components/base/AppIcon.vue'

const pondStore = usePondStore()
const ui = useUiStore()
const { activeId } = storeToRefs(pondStore)

const tab = ref<'operation' | 'aerator'>('operation')
const loading = ref(false)
const page = ref(1)
const size = 20

const operation = ref<PageResult<OperationLog> | null>(null)
const aerator = ref<PageResult<AeratorLog> | null>(null)

const current = computed(() => (tab.value === 'operation' ? operation.value : aerator.value))
const totalPages = computed(() => current.value?.pages ?? 0)
const rows = computed(() => current.value?.records ?? [])

async function load() {
  loading.value = true
  try {
    if (tab.value === 'operation') {
      operation.value = await logApi.operation({ page: page.value, size })
    } else {
      aerator.value = await logApi.aerator({ page: page.value, size, pondId: activeId.value ?? undefined })
    }
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    loading.value = false
  }
}

function switchTab(next: 'operation' | 'aerator') {
  tab.value = next
  page.value = 1
  load()
}

function go(delta: number) {
  const next = page.value + delta
  if (next < 1 || (totalPages.value && next > totalPages.value)) return
  page.value = next
  load()
}

watch(() => pondStore.activeId, () => {
  page.value = 1
  load()
})

onMounted(load)
</script>

<template>
  <div class="toolbar" style="margin-bottom: 14px">
    <div class="tabs">
      <button class="tab" :class="{ 'is-active': tab === 'operation' }" @click="switchTab('operation')">
        操作记录
      </button>
      <button class="tab" :class="{ 'is-active': tab === 'aerator' }" @click="switchTab('aerator')">
        增氧机动作
      </button>
    </div>
    <span class="small muted">共 {{ current?.total ?? 0 }} 条</span>
    <div class="grow" />
    <button class="btn" :disabled="loading" @click="load">
      <AppIcon name="refresh" :size="13" /> 刷新
    </button>
  </div>

  <section class="card">
    <div class="card-body flush">
      <div class="table-wrap">
        <table v-if="tab === 'operation'" class="table">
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
            <tr v-for="log in rows as OperationLog[]" :key="log.id">
              <td class="num">{{ dateTime(log.createTime) }}</td>
              <td>{{ log.moduleDesc }}</td>
              <td><span class="tag">{{ log.actionDesc }}</span></td>
              <td style="max-width: 420px">{{ log.detail }}</td>
              <td>{{ log.operator }}</td>
              <td class="num">{{ dateTime(log.pondTime) }}</td>
            </tr>
            <tr v-if="!rows.length">
              <td colspan="6"><div class="empty">{{ loading ? '加载中…' : '暂无记录' }}</div></td>
            </tr>
          </tbody>
        </table>

        <table v-else class="table">
          <thead>
            <tr>
              <th>时间</th>
              <th>鱼塘</th>
              <th>动作</th>
              <th>触发原因</th>
              <th>溶氧</th>
              <th>操作人</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="log in rows as AeratorLog[]" :key="log.id">
              <td class="num">{{ dateTime(log.pondTime) }}</td>
              <td>#{{ log.pondId }}</td>
              <td>
                <span class="pill" :data-tone="log.action === 'on' ? 'success' : 'muted'">
                  {{ log.actionDesc }}
                </span>
              </td>
              <td style="max-width: 380px">{{ log.triggerReason }}</td>
              <td class="num">{{ num(log.doValue) }}</td>
              <td>{{ log.operator || '系统' }}</td>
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

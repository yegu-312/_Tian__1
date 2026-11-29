<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useUiStore } from '@/stores/ui'
import { adminApi } from '@/api/admin'
import type { AdminPond } from '@/api/types'
import { num } from '@/utils/format'

const ui = useUiStore()
const loading = ref(false)
const ponds = ref<AdminPond[]>([])
const keyword = ref('')

const filtered = computed(() => {
  const key = keyword.value.trim()
  if (!key) return ponds.value
  return ponds.value.filter(
    (p) => p.pondName.includes(key) || (p.ownerName ?? '').includes(key),
  )
})

const activeCount = computed(() => ponds.value.filter((p) => p.lifecycle === 'active').length)
const totalArea = computed(() =>
  ponds.value.reduce((acc, p) => acc + Number(p.areaMu ?? 0), 0),
)

async function load() {
  loading.value = true
  try {
    ponds.value = await adminApi.ponds()
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="toolbar" style="margin-bottom: 14px">
    <input v-model="keyword" class="input" placeholder="搜索鱼塘或归属人" style="width: 240px" />
    <span class="pill" data-tone="success">在养 {{ activeCount }}</span>
    <span class="pill" data-tone="info">合计 {{ num(totalArea, 1) }} 亩</span>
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
              <th>归属</th>
              <th>位置</th>
              <th>面积</th>
              <th>品种</th>
              <th>模式</th>
              <th>状态</th>
              <th>生命周期</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="pond in filtered" :key="pond.id">
              <td><strong>{{ pond.pondName }}</strong></td>
              <td>{{ pond.ownerName || '未归属' }}</td>
              <td>{{ pond.addressRegion || '—' }}</td>
              <td class="num">{{ pond.areaMu ?? '—' }}</td>
              <td>{{ pond.species || '—' }}</td>
              <td>{{ pond.cultureMode || '—' }}</td>
              <td>
                <span class="pill" :data-tone="pond.status === '在养' ? 'success' : 'muted'">
                  {{ pond.status || '—' }}
                </span>
              </td>
              <td><span class="tag">{{ pond.lifecycle || '—' }}</span></td>
            </tr>
            <tr v-if="!filtered.length">
              <td colspan="8"><div class="empty">{{ loading ? '加载中…' : '没有匹配的鱼塘' }}</div></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>

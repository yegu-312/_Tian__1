<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useUiStore } from '@/stores/ui'
import { adminApi } from '@/api/admin'
import type { AdminUser } from '@/api/types'

const ui = useUiStore()
const loading = ref(false)
const users = ref<AdminUser[]>([])
const keyword = ref('')

const filtered = computed(() => {
  const key = keyword.value.trim().toLowerCase()
  if (!key) return users.value
  return users.value.filter(
    (u) => u.username.toLowerCase().includes(key) || (u.displayName ?? '').toLowerCase().includes(key),
  )
})

async function load() {
  loading.value = true
  try {
    users.value = await adminApi.users()
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    loading.value = false
  }
}

async function toggle(user: AdminUser) {
  const action = user.enabled ? '停用' : '启用'
  if (!window.confirm(`确定${action}账号「${user.username}」？`)) return
  try {
    await adminApi.toggleUser(user.id)
    ui.success(`账号已${action}`)
    await load()
  } catch (e) {
    ui.error((e as Error).message)
  }
}

onMounted(load)
</script>

<template>
  <div class="toolbar" style="margin-bottom: 14px">
    <input v-model="keyword" class="input" placeholder="搜索账号或显示名" style="width: 240px" />
    <span class="small muted">共 {{ filtered.length }} 个账号</span>
    <div class="grow" />
    <button class="btn" :disabled="loading" @click="load">刷新</button>
  </div>

  <section class="card">
    <div class="card-body flush">
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>账号</th>
              <th>显示名称</th>
              <th>角色</th>
              <th>鱼塘数</th>
              <th>状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="user in filtered" :key="user.id">
              <td class="mono">{{ user.username }}</td>
              <td>{{ user.displayName || '—' }}</td>
              <td>
                <span class="pill" :data-tone="user.role === 'admin' ? 'violet' : 'primary'">
                  {{ user.role === 'admin' ? '管理员' : '养殖户' }}
                </span>
              </td>
              <td class="num">{{ user.pondCount }}</td>
              <td>
                <span class="pill" :data-tone="user.enabled ? 'success' : 'muted'">
                  <i class="dot" />{{ user.enabled ? '启用' : '停用' }}
                </span>
              </td>
              <td>
                <button class="btn btn-sm" :disabled="user.username === 'admin'" @click="toggle(user)">
                  {{ user.enabled ? '停用' : '启用' }}
                </button>
              </td>
            </tr>
            <tr v-if="!filtered.length">
              <td colspan="6"><div class="empty">{{ loading ? '加载中…' : '没有匹配的账号' }}</div></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>

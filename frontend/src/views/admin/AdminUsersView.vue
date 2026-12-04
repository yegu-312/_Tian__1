<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useUiStore } from '@/stores/ui'
import { adminApi } from '@/api/admin'
import type { AdminUser, PageResult } from '@/api/types'
import RegionFilter from '@/components/admin/RegionFilter.vue'

const ui = useUiStore()
const loading = ref(false)
const data = ref<PageResult<AdminUser> | null>(null)
const keyword = ref('')
const role = ref('')
const enabled = ref('')
const verified = ref('')
const city = ref('')
const county = ref('')
const page = ref(1)
const size = ref(20)

const rows = computed(() => data.value?.records ?? [])
const total = computed(() => data.value?.total ?? 0)
const totalPages = computed(() => data.value?.pages ?? 0)

async function load() {
  loading.value = true
  try {
    data.value = await adminApi.users({
      page: page.value,
      size: size.value,
      keyword: keyword.value.trim() || undefined,
      role: role.value || undefined,
      enabled: enabled.value === '' ? undefined : Number(enabled.value),
      verified: verified.value === '' ? undefined : verified.value === '1',
      city: city.value || undefined,
      county: county.value || undefined,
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
  role.value = ''
  enabled.value = ''
  verified.value = ''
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
  <div class="toolbar filter-toolbar">
    <input
      v-model="keyword"
      class="input search-input"
      placeholder="搜索账号、名称、实名或手机号"
      @keyup.enter="applyFilter"
    />
    <select v-model="role" class="select" @change="applyFilter">
      <option value="">全部角色</option>
      <option value="admin">管理员</option>
      <option value="farmer">养殖户</option>
    </select>
    <select v-model="enabled" class="select" @change="applyFilter">
      <option value="">全部状态</option>
      <option value="1">启用</option>
      <option value="0">停用</option>
    </select>
    <select v-model="verified" class="select" @change="applyFilter">
      <option value="">全部实名</option>
      <option value="1">已实名</option>
      <option value="0">未实名</option>
    </select>
    <RegionFilter v-model:city="city" v-model:county="county" @change="applyFilter" />
    <button class="btn btn-primary" :disabled="loading" @click="applyFilter">查询</button>
    <button class="btn" :disabled="loading" @click="resetFilter">重置</button>
    <div class="grow" />
    <span class="toolbar-total">共 <b>{{ total }}</b> 个账号</span>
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
              <th>实名认证</th>
              <th>主要区域</th>
              <th>鱼塘数</th>
              <th>状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="user in rows" :key="user.id">
              <td class="mono">{{ user.username }}</td>
              <td>{{ user.displayName || '—' }}</td>
              <td>
                <span class="pill" :data-tone="user.role === 'admin' ? 'violet' : 'primary'">
                  {{ user.role === 'admin' ? '管理员' : '养殖户' }}
                </span>
              </td>
              <td>
                <span
                  class="pill"
                  :data-tone="user.role === 'admin' ? 'muted' : user.verified ? 'success' : 'warning'"
                >
                  {{ user.role === 'admin' ? '无需实名' : user.verified ? '已实名' : '未实名' }}
                </span>
                <div v-if="user.realName" class="small muted">{{ user.realName }}</div>
                <div v-if="user.phoneMasked" class="small muted mono">{{ user.phoneMasked }}</div>
              </td>
              <td>{{ user.region || '—' }}</td>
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
            <tr v-if="!rows.length">
              <td colspan="8"><div class="empty">{{ loading ? '加载中…' : '没有匹配的账号' }}</div></td>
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
  width: 240px;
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

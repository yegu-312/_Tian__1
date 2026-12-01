<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useUiStore } from '@/stores/ui'
import { adminApi } from '@/api/admin'
import type { Notice } from '@/api/types'
import { dateTime } from '@/utils/format'

const ui = useUiStore()
const loading = ref(false)
const saving = ref(false)
const notices = ref<Notice[]>([])
const editingId = ref<number | null>(null)
const keyword = ref('')
const statusFilter = ref('')

const form = reactive({
  title: '',
  content: '',
  level: 'info' as 'info' | 'warn',
})

const filteredNotices = computed(() => {
  const key = keyword.value.trim().toLowerCase()
  return notices.value.filter((notice) => {
    const matchesStatus =
      !statusFilter.value ||
      (statusFilter.value === 'published' ? notice.published === 1 : notice.published !== 1)
    const matchesKeyword =
      !key ||
      notice.title.toLowerCase().includes(key) ||
      (notice.content ?? '').toLowerCase().includes(key)
    return matchesStatus && matchesKeyword
  })
})

const publishedCount = computed(() => notices.value.filter((notice) => notice.published === 1).length)
const offlineCount = computed(() => notices.value.filter((notice) => notice.published !== 1).length)

async function load() {
  loading.value = true
  try {
    notices.value = await adminApi.notices()
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    loading.value = false
  }
}

function resetForm() {
  editingId.value = null
  form.title = ''
  form.content = ''
  form.level = 'info'
}

function startEdit(notice: Notice) {
  editingId.value = notice.id
  form.title = notice.title
  form.content = notice.content ?? ''
  form.level = notice.level === 'warn' ? 'warn' : 'info'
}

async function submit() {
  if (!form.title.trim() || !form.content.trim()) {
    ui.warn('标题与内容都不能为空')
    return
  }
  saving.value = true
  try {
    const payload = {
      title: form.title.trim(),
      content: form.content.trim(),
      level: form.level,
    }
    if (editingId.value) {
      await adminApi.updateNotice(editingId.value, payload)
      ui.success('公告已更新')
    } else {
      await adminApi.createNotice(payload)
      ui.success('公告已发布')
    }
    resetForm()
    await load()
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    saving.value = false
  }
}

async function toggle(notice: Notice) {
  try {
    await adminApi.toggleNotice(notice.id)
    await load()
    ui.success(notice.published ? '公告已下架' : '公告已发布')
  } catch (e) {
    ui.error((e as Error).message)
  }
}

async function remove(notice: Notice) {
  if (!window.confirm(`确定删除公告「${notice.title}」？删除后不可恢复。`)) return
  try {
    await adminApi.deleteNotice(notice.id)
    if (editingId.value === notice.id) resetForm()
    await load()
    ui.success('公告已删除')
  } catch (e) {
    ui.error((e as Error).message)
  }
}

onMounted(load)
</script>

<template>
  <div class="split">
    <section class="card notice-form-card">
      <div class="card-head">
        <div class="card-title">{{ editingId ? '编辑公告' : '发布公告' }}</div>
        <button v-if="editingId" class="btn btn-ghost btn-sm" @click="resetForm">取消编辑</button>
      </div>
      <div class="card-body">
        <form class="stack" @submit.prevent="submit">
          <label class="field">
            <span class="field-label">标题</span>
            <input v-model="form.title" class="input" maxlength="64" placeholder="如 明日凌晨停氧检修" />
          </label>
          <label class="field">
            <span class="field-label">级别</span>
            <select v-model="form.level" class="select">
              <option value="info">普通通知</option>
              <option value="warn">重要提醒</option>
            </select>
          </label>
          <label class="field">
            <span class="field-label">内容</span>
            <textarea
              v-model="form.content"
              class="textarea"
              maxlength="500"
              placeholder="养殖户登录后会在顶部看到这条公告"
            />
          </label>
          <button class="btn btn-primary" type="submit" :disabled="saving">
            <span v-if="saving" class="spinner" /> {{ editingId ? '保存修改' : '发布' }}
          </button>
        </form>
      </div>
    </section>

    <section class="card">
      <div class="card-head notice-head">
        <div>
          <div class="card-title">往期公告 <span class="tag">{{ notices.length }}</span></div>
          <p class="small muted" style="margin: 5px 0 0">
            已发布 {{ publishedCount }} 条 · 已下架 {{ offlineCount }} 条
          </p>
        </div>
        <button class="btn btn-ghost btn-sm" :disabled="loading" @click="load">刷新</button>
      </div>
      <div class="card-body flush">
        <div class="toolbar notice-toolbar">
          <input
            v-model="keyword"
            class="input"
            placeholder="搜索标题或内容"
            style="width: 220px"
            @keyup.enter="load"
          />
          <select v-model="statusFilter" class="select" style="width: 130px">
            <option value="">全部状态</option>
            <option value="published">已发布</option>
            <option value="offline">已下架</option>
          </select>
          <div class="grow" />
          <span class="small muted">显示 {{ filteredNotices.length }} 条</span>
        </div>

        <div v-if="!filteredNotices.length" class="empty">
          {{ loading ? '加载中…' : keyword || statusFilter ? '没有匹配的公告' : '还没有往期公告' }}
        </div>
        <ul v-else class="notice-list">
          <li v-for="notice in filteredNotices" :key="notice.id">
            <div class="row between notice-title-row">
              <div class="row" style="gap: 8px; min-width: 0">
                <span class="pill" :data-tone="notice.level === 'warn' ? 'warning' : 'info'">
                  {{ notice.level === 'warn' ? '重要' : '通知' }}
                </span>
                <strong class="notice-title">{{ notice.title }}</strong>
              </div>
              <span class="pill" :data-tone="notice.published ? 'success' : 'muted'">
                {{ notice.published ? '已发布' : '已下架' }}
              </span>
            </div>
            <p class="notice-content">{{ notice.content }}</p>
            <div class="row between notice-foot">
              <span class="small muted">
                {{ notice.publishBy || '—' }} · {{ notice.publishTime ? dateTime(notice.publishTime) : '—' }}
              </span>
              <div class="row notice-actions">
                <button class="btn btn-sm" @click="startEdit(notice)">编辑</button>
                <button class="btn btn-sm" @click="toggle(notice)">
                  {{ notice.published ? '下架' : '发布' }}
                </button>
                <button class="btn btn-sm btn-danger" @click="remove(notice)">删除</button>
              </div>
            </div>
          </li>
        </ul>
      </div>
    </section>
  </div>
</template>

<style scoped>
.split {
  display: grid;
  grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.6fr);
  gap: 16px;
}

.stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.notice-form-card {
  align-self: start;
}

.notice-head {
  align-items: flex-start;
}

.notice-toolbar {
  padding: 12px 20px;
  margin-bottom: 0;
  border-bottom: 1px solid var(--border);
}

.notice-list li {
  padding: 14px 20px;
  border-bottom: 1px solid var(--border);
}

.notice-list li:last-child {
  border-bottom: none;
}

.notice-title-row {
  gap: 12px;
}

.notice-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.notice-content {
  margin: 7px 0 5px;
  color: var(--ink-2);
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-word;
}

.notice-foot {
  gap: 12px;
  align-items: center;
}

.notice-actions {
  gap: 6px;
  flex-wrap: wrap;
  justify-content: flex-end;
}

@media (max-width: 980px) {
  .split {
    grid-template-columns: minmax(0, 1fr);
  }

  .notice-toolbar {
    flex-wrap: wrap;
  }
}
</style>

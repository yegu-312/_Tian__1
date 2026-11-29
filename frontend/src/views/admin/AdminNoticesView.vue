<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { useUiStore } from '@/stores/ui'
import { adminApi } from '@/api/admin'
import type { Notice } from '@/api/types'
import { dateTime } from '@/utils/format'

const ui = useUiStore()
const loading = ref(false)
const saving = ref(false)
const notices = ref<Notice[]>([])

const form = reactive({
  title: '',
  content: '',
  level: 'info' as 'info' | 'warn',
})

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

async function create() {
  if (!form.title.trim() || !form.content.trim()) {
    ui.warn('标题与内容都不能为空')
    return
  }
  saving.value = true
  try {
    await adminApi.createNotice({
      title: form.title.trim(),
      content: form.content.trim(),
      level: form.level,
    })
    form.title = ''
    form.content = ''
    form.level = 'info'
    await load()
    ui.success('公告已发布')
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
    ui.success(notice.published ? '公告已下架' : '公告已上架')
  } catch (e) {
    ui.error((e as Error).message)
  }
}

onMounted(load)
</script>

<template>
  <div class="split">
    <section class="card">
      <div class="card-head"><div class="card-title">发布公告</div></div>
      <div class="card-body">
        <form class="stack" @submit.prevent="create">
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
            <textarea v-model="form.content" class="textarea" maxlength="500" placeholder="养殖户登录后会在顶部看到这条公告" />
          </label>
          <button class="btn btn-primary" type="submit" :disabled="saving">
            <span v-if="saving" class="spinner" /> 发布
          </button>
        </form>
      </div>
    </section>

    <section class="card">
      <div class="card-head">
        <div class="card-title">全部公告 <span class="tag">{{ notices.length }}</span></div>
        <button class="btn btn-ghost btn-sm" :disabled="loading" @click="load">刷新</button>
      </div>
      <div class="card-body flush">
        <div v-if="!notices.length" class="empty">{{ loading ? '加载中…' : '还没有公告' }}</div>
        <ul v-else class="notice-list">
          <li v-for="notice in notices" :key="notice.id">
            <div class="row between">
              <div class="row" style="gap: 8px">
                <span class="pill" :data-tone="notice.level === 'warn' ? 'warning' : 'info'">
                  {{ notice.level === 'warn' ? '重要' : '通知' }}
                </span>
                <strong>{{ notice.title }}</strong>
              </div>
              <span class="pill" :data-tone="notice.published ? 'success' : 'muted'">
                {{ notice.published ? '已发布' : '已下架' }}
              </span>
            </div>
            <p class="small" style="margin: 6px 0 4px; color: var(--ink-2)">{{ notice.content }}</p>
            <div class="row between">
              <span class="small muted">
                {{ notice.publishBy }} · {{ dateTime(notice.publishTime) }}
              </span>
              <button class="btn btn-sm" @click="toggle(notice)">
                {{ notice.published ? '下架' : '重新发布' }}
              </button>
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
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr);
  gap: 16px;
}

.stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.notice-list li {
  padding: 14px 20px;
  border-bottom: 1px solid var(--border);
}

.notice-list li:last-child {
  border-bottom: none;
}

@media (max-width: 980px) {
  .split {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { useUiStore } from '@/stores/ui'
import { adminApi } from '@/api/admin'

const ui = useUiStore()
const loading = ref(false)
const saving = ref(false)

const form = reactive({
  registrationEnabled: true,
  retentionDays: '31',
})

async function load() {
  loading.value = true
  try {
    const data = await adminApi.settings()
    form.registrationEnabled = Boolean(data.registrationEnabled)
    form.retentionDays = String(data.retentionDays ?? '31')
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    loading.value = false
  }
}

async function save() {
  const days = Number(form.retentionDays)
  if (!Number.isFinite(days) || days < 1 || days > 365) {
    ui.warn('保留天数需要在 1 - 365 之间')
    return
  }
  saving.value = true
  try {
    await adminApi.updateSettings({
      registrationEnabled: form.registrationEnabled,
      retentionDays: String(Math.round(days)),
    })
    ui.success('平台设置已保存')
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    saving.value = false
  }
}

onMounted(load)
</script>

<template>
  <div v-if="loading" class="card"><div class="empty">加载设置…</div></div>

  <div v-else class="card" style="max-width: 720px">
    <div class="card-head"><div class="card-title">平台设置</div></div>
    <div class="card-body">
      <form class="stack" @submit.prevent="save">
        <div class="row between">
          <div>
            <div class="strong" style="font-size: 13px">开放注册</div>
            <div class="small muted">关闭后登录页的注册入口会失效，只能由管理员建号</div>
          </div>
          <button
            type="button"
            class="switch"
            :class="{ 'is-on': form.registrationEnabled }"
            @click="form.registrationEnabled = !form.registrationEnabled"
          />
        </div>

        <div class="divider" />

        <label class="field">
          <span class="field-label">历史数据保留天数</span>
          <input v-model="form.retentionDays" class="input mono" type="number" min="1" max="365" />
          <span class="field-hint">每天 03:40 清理更早的采样，页面最多回看同样天数</span>
        </label>

        <div class="row" style="justify-content: flex-end">
          <button class="btn btn-primary" type="submit" :disabled="saving">
            <span v-if="saving" class="spinner" /> 保存设置
          </button>
        </div>
      </form>
    </div>
  </div>
</template>

<style scoped>
.stack {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
</style>

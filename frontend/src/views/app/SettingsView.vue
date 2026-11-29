<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { storeToRefs } from 'pinia'
import { usePondStore } from '@/stores/pond'
import { useAuthStore } from '@/stores/auth'
import { useRealtimeStore } from '@/stores/realtime'
import { useUiStore } from '@/stores/ui'
import { authApi } from '@/api/auth'
import { settingApi } from '@/api/farm'
import AppIcon from '@/components/base/AppIcon.vue'

const pondStore = usePondStore()
const auth = useAuthStore()
const realtime = useRealtimeStore()
const ui = useUiStore()
const router = useRouter()
const { activeId } = storeToRefs(pondStore)

const loading = ref(false)
const saving = ref(false)
const accountBusy = ref(false)

const sim = reactive({
  safetyVetoEnabled: true,
  stepSeconds: 60,
  sampleIntervalSec: 60,
})

const account = reactive({
  currentPassword: '',
  newUsername: '',
  newPassword: '',
  confirmPassword: '',
})

async function load() {
  loading.value = true
  try {
    const data = await settingApi.get(activeId.value ?? undefined)
    sim.safetyVetoEnabled = Boolean(data.safetyVetoEnabled)
    sim.stepSeconds = Number(data.stepSeconds ?? 60)
    sim.sampleIntervalSec = Number(data.sampleIntervalSec ?? 60)
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    loading.value = false
  }
}

async function saveSim() {
  if (sim.stepSeconds % 60 !== 0 || sim.sampleIntervalSec % 60 !== 0) {
    ui.warn('步长与采样间隔都必须是 60 的整数倍')
    return
  }
  saving.value = true
  try {
    await settingApi.update(
      {
        safetyVetoEnabled: sim.safetyVetoEnabled,
        stepSeconds: sim.stepSeconds,
        sampleIntervalSec: sim.sampleIntervalSec,
      },
      activeId.value ?? undefined,
    )
    ui.success('仿真设置已保存')
    await realtime.refresh(activeId.value)
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    saving.value = false
  }
}

async function saveAccount() {
  if (!account.currentPassword) {
    ui.warn('请输入当前密码')
    return
  }
  if (account.newPassword && account.newPassword !== account.confirmPassword) {
    ui.warn('两次输入的新密码不一致')
    return
  }
  accountBusy.value = true
  try {
    await authApi.updateAccount({
      currentPassword: account.currentPassword,
      newUsername: account.newUsername || undefined,
      newPassword: account.newPassword || undefined,
    })
    account.currentPassword = ''
    account.newPassword = ''
    account.confirmPassword = ''
    ui.success('账号信息已更新')
    await auth.fetchMe()
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    accountBusy.value = false
  }
}

async function resetSim() {
  if (!window.confirm('重置会清空当前塘的内存缓冲并重新开始仿真，历史采样保留。继续？')) return
  try {
    await settingApi.reset(activeId.value ?? undefined)
    await realtime.refresh(activeId.value)
    ui.success('仿真已重置')
  } catch (e) {
    ui.error((e as Error).message)
  }
}

async function deleteAccount() {
  if (!account.currentPassword) {
    ui.warn('删除账号需要在「账号安全」里填写当前密码')
    return
  }
  if (!window.confirm('注销后账号与名下鱼塘归属会被移除，且无法恢复。确认继续？')) return
  try {
    await authApi.deleteAccount(account.currentPassword)
    realtime.reset()
    auth.clear()
    await router.replace('/login')
  } catch (e) {
    ui.error((e as Error).message)
  }
}

onMounted(load)
</script>

<template>
  <div v-if="loading" class="card"><div class="empty">加载设置…</div></div>

  <div v-else class="split">
    <section class="card">
      <div class="card-head">
        <div class="card-title">仿真参数</div>
        <span class="pill" data-tone="info">{{ pondStore.activeName }}</span>
      </div>
      <div class="card-body">
        <form class="form-grid" @submit.prevent="saveSim">
          <label class="field span-2">
            <span class="field-label">安全否决</span>
            <div class="row between" style="gap: 12px">
              <span class="small muted grow">
                开启后，只要溶氧跌破安全底线就强制增氧，忽略停机阈值与手动停机。
              </span>
              <button
                type="button"
                class="switch"
                :class="{ 'is-on': sim.safetyVetoEnabled }"
                @click="sim.safetyVetoEnabled = !sim.safetyVetoEnabled"
              />
            </div>
          </label>

          <label class="field">
            <span class="field-label">计算步长（秒）</span>
            <input v-model.number="sim.stepSeconds" class="input mono" type="number" step="60" min="60" max="3600" />
            <span class="field-hint">60 - 3600，且必须是 60 的整数倍</span>
          </label>

          <label class="field">
            <span class="field-label">采样间隔（秒）</span>
            <input v-model.number="sim.sampleIntervalSec" class="input mono" type="number" step="60" min="60" max="86400" />
            <span class="field-hint">60 - 86400，决定历史曲线的点距</span>
          </label>

          <div class="span-2 row" style="justify-content: flex-end">
            <button class="btn btn-primary" type="submit" :disabled="saving">
              <span v-if="saving" class="spinner" /> 保存设置
            </button>
          </div>
        </form>
      </div>
    </section>

    <div class="side">
      <section class="card">
        <div class="card-head"><div class="card-title">账号安全</div></div>
        <div class="card-body">
          <form class="form-grid" @submit.prevent="saveAccount">
            <label class="field span-2">
              <span class="field-label">当前密码（必填）</span>
              <input v-model="account.currentPassword" class="input" type="password" autocomplete="current-password" />
            </label>
            <label class="field span-2">
              <span class="field-label">新账号名</span>
              <input v-model="account.newUsername" class="input" :placeholder="auth.user?.username" maxlength="32" />
            </label>
            <label class="field">
              <span class="field-label">新密码</span>
              <input v-model="account.newPassword" class="input" type="password" autocomplete="new-password" />
            </label>
            <label class="field">
              <span class="field-label">确认新密码</span>
              <input v-model="account.confirmPassword" class="input" type="password" autocomplete="new-password" />
            </label>
            <div class="span-2 row" style="justify-content: flex-end">
              <button class="btn btn-primary" type="submit" :disabled="accountBusy">
                <span v-if="accountBusy" class="spinner" /> 更新账号
              </button>
            </div>
          </form>
        </div>
      </section>

      <section class="card">
        <div class="card-head"><div class="card-title">危险操作</div></div>
        <div class="card-body">
          <div class="row between" style="margin-bottom: 12px">
            <div>
              <div class="strong" style="font-size: 13px">重置仿真</div>
              <div class="small muted">清空内存缓冲，历史采样保留</div>
            </div>
            <button class="btn btn-sm" @click="resetSim">
              <AppIcon name="refresh" :size="12" /> 重置
            </button>
          </div>
          <div class="row between">
            <div>
              <div class="strong" style="font-size: 13px">注销账号</div>
              <div class="small muted">需要上方已填写当前密码</div>
            </div>
            <button class="btn btn-sm btn-danger" @click="deleteAccount">注销</button>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.split {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
  gap: 16px;
}

.side {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.span-2 {
  grid-column: span 2;
}

@media (max-width: 1080px) {
  .split {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>

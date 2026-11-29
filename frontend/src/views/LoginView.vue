<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useUiStore } from '@/stores/ui'
import { ApiError } from '@/api/client'
import type { Portal } from '@/api/auth'
import AppIcon from '@/components/base/AppIcon.vue'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const ui = useUiStore()

const portal = ref<Exclude<Portal, ''>>('user')
const mode = ref<'login' | 'register'>('login')
const error = ref('')
const submitting = ref(false)

const form = reactive({
  username: '',
  password: '',
  displayName: '',
  confirmPassword: '',
})

const isRegister = computed(() => mode.value === 'register')
const canSubmit = computed(() => {
  if (submitting.value) return false
  if (!form.username.trim() || !form.password) return false
  if (isRegister.value) return form.password.length >= 6 && form.password === form.confirmPassword
  return true
})

function switchPortal(next: 'user' | 'admin') {
  portal.value = next
  error.value = ''
  if (next === 'admin') mode.value = 'login'
}

function switchMode(next: 'login' | 'register') {
  mode.value = next
  error.value = ''
}

async function submit() {
  if (!canSubmit.value) return
  error.value = ''
  submitting.value = true
  try {
    if (isRegister.value) {
      await auth.register({
        username: form.username.trim(),
        displayName: form.displayName.trim(),
        password: form.password,
        confirmPassword: form.confirmPassword,
      })
      ui.success('注册成功，已自动登录')
    } else {
      await auth.login(form.username.trim(), form.password, portal.value)
    }
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : ''
    // 管理员默认回管理台；只有回跳目标本身就在 /admin 下才沿用
    const fallback = auth.isAdmin
      ? redirect.startsWith('/admin')
        ? redirect
        : '/admin/overview'
      : redirect || '/overview'
    await router.replace(fallback)
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : '登录失败，请稍后重试'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="login-page">
    <section class="login-aside">
      <div class="aside-inner">
        <div class="row" style="gap: 10px">
          <div class="aside-mark"><AppIcon name="waves" :size="20" /></div>
          <div>
            <div class="aside-brand">AquaGuard</div>
            <div class="aside-brand-sub">鱼塘溶氧管理系统</div>
          </div>
        </div>

        <div class="aside-copy">
          <h1>把每一口塘的溶氧，<br />管成一条可解释的曲线。</h1>
          <p>
            水体物理模型每秒推演一次，产氧、耗氧、增氧机动作与电费成本同源同账，
            告警有据可查。
          </p>
        </div>

        <ul class="aside-points">
          <li><span>01</span> 溶氧、水温、pH、氨氮四项实时同屏</li>
          <li><span>02</span> 阈值启停 + 安全底线双保险</li>
          <li><span>03</span> 峰平谷电价核算到每一度电</li>
        </ul>
      </div>
      <svg class="aside-waves" viewBox="0 0 480 200" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 120c60-38 120-38 180 0s120 38 180 0 120-38 180 0v80H0Z" fill="rgba(37,185,167,0.14)" />
        <path d="M0 150c60-30 120-30 180 0s120 30 180 0 120-30 180 0v50H0Z" fill="rgba(37,185,167,0.10)" />
      </svg>
    </section>

    <section class="login-main">
      <div class="login-card">
        <div class="tabs" style="margin-bottom: 22px">
          <button class="tab" :class="{ 'is-active': portal === 'user' }" @click="switchPortal('user')">
            养殖端
          </button>
          <button class="tab" :class="{ 'is-active': portal === 'admin' }" @click="switchPortal('admin')">
            管理端
          </button>
        </div>

        <h2 class="login-title">{{ isRegister ? '注册养殖账号' : '登录' }}</h2>
        <p class="login-sub">
          {{
            isRegister
              ? '注册后即可在管理端审批鱼塘，审批通过才能开始仿真'
              : portal === 'admin'
                ? '管理员账号请从管理端进入'
                : '使用养殖户账号登录查看自己的塘口'
          }}
        </p>

        <form class="login-form" @submit.prevent="submit">
          <label class="field">
            <span class="field-label">账号</span>
            <input
              v-model="form.username"
              class="input"
              autocomplete="username"
              placeholder="用户名"
              :disabled="submitting"
            />
          </label>

          <label v-if="isRegister" class="field">
            <span class="field-label">显示名称</span>
            <input
              v-model="form.displayName"
              class="input"
              placeholder="留空则使用账号名"
              :disabled="submitting"
            />
          </label>

          <label class="field">
            <span class="field-label">密码</span>
            <input
              v-model="form.password"
              class="input"
              type="password"
              :autocomplete="isRegister ? 'new-password' : 'current-password'"
              placeholder="6 - 64 位"
              :disabled="submitting"
            />
          </label>

          <label v-if="isRegister" class="field">
            <span class="field-label">确认密码</span>
            <input
              v-model="form.confirmPassword"
              class="input"
              type="password"
              autocomplete="new-password"
              placeholder="再输入一次"
              :disabled="submitting"
            />
          </label>

          <p v-if="error" class="login-error">{{ error }}</p>

          <button class="btn btn-primary login-submit" type="submit" :disabled="!canSubmit">
            <span v-if="submitting" class="spinner" />
            {{ isRegister ? '注册并登录' : '登录' }}
          </button>
        </form>

        <div class="login-foot">
          <button v-if="portal === 'user'" class="link" @click="switchMode(isRegister ? 'login' : 'register')">
            {{ isRegister ? '已有账号，去登录' : '没有账号？注册养殖户' }}
          </button>
          <span v-else class="small muted">管理员账号由系统初始化，默认 admin / 123456</span>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.login-page {
  min-height: 100vh;
  display: grid;
  grid-template-columns: 1.05fr 1fr;
  background: var(--bg);
}

.login-aside {
  position: relative;
  overflow: hidden;
  background: #0a3438;
  color: #eaf6f4;
  display: flex;
  align-items: center;
  padding: 56px;
}

.aside-inner {
  position: relative;
  z-index: 1;
  max-width: 460px;
  display: flex;
  flex-direction: column;
  gap: 40px;
}

.aside-mark {
  width: 38px;
  height: 38px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  background: rgba(37, 185, 167, 0.18);
  color: #6ee0cd;
}

.aside-brand {
  font-size: 16px;
  font-weight: 500;
  letter-spacing: 0.3px;
}

.aside-brand-sub {
  font-size: 11px;
  color: rgba(234, 246, 244, 0.6);
  letter-spacing: 0.6px;
}

.aside-copy h1 {
  font-size: 30px;
  line-height: 1.42;
  font-weight: 500;
  letter-spacing: -0.4px;
  margin-bottom: 14px;
}

.aside-copy p {
  font-size: 13.5px;
  line-height: 1.8;
  color: rgba(234, 246, 244, 0.66);
}

.aside-points {
  display: flex;
  flex-direction: column;
  gap: 12px;
  font-size: 13px;
  color: rgba(234, 246, 244, 0.78);
}

.aside-points li {
  display: flex;
  gap: 12px;
  align-items: baseline;
}

.aside-points span {
  font-family: var(--font-mono);
  font-size: 11px;
  color: #6ee0cd;
}

.aside-waves {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  width: 100%;
  height: 200px;
}

.login-main {
  display: grid;
  place-items: center;
  padding: 40px 32px;
}

.login-card {
  width: min(400px, 100%);
}

.login-title {
  font-size: 24px;
  font-weight: 500;
  letter-spacing: -0.3px;
}

.login-sub {
  margin-top: 6px;
  margin-bottom: 24px;
  font-size: 13px;
  color: var(--muted);
  line-height: 1.7;
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.login-error {
  font-size: 12.5px;
  color: var(--danger);
  background: var(--danger-soft);
  border-radius: 8px;
  padding: 8px 10px;
}

.login-submit {
  height: 40px;
  margin-top: 4px;
  font-size: 14px;
}

.login-foot {
  margin-top: 18px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

.link {
  border: none;
  background: none;
  padding: 0;
  color: var(--primary-strong);
  font-size: 12.5px;
  cursor: pointer;
}

.link:hover {
  text-decoration: underline;
}

@media (max-width: 980px) {
  .login-page {
    grid-template-columns: 1fr;
  }
  .login-aside {
    display: none;
  }
}
</style>

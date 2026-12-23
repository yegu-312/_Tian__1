<script setup lang="ts">
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { ApiError } from '@/api/client'

const REMEMBER_KEY = 'aquaguard.account'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const account = ref('')
const password = ref('')
const showPassword = ref(false)
const remember = ref(false)
const busy = ref(false)
const errorMessage = ref('')
const toast = ref('')
const accountInput = ref<HTMLInputElement | null>(null)
const errors = reactive({ account: false, password: false })
let toastTimer: ReturnType<typeof setTimeout> | undefined

const registerOpen = ref(false)
const registerBusy = ref(false)
const registerMessage = ref('')
const registerPasswordVisible = ref(false)
const registerForm = reactive({
  username: '',
  displayName: '',
  password: '',
  confirmPassword: '',
  role: 'farmer' as 'farmer' | 'admin',
})
const registerErrors = reactive({ username: false, password: false, confirmPassword: false })

function clearErrors() {
  errors.account = false
  errors.password = false
  errorMessage.value = ''
}

function clearError(key: 'account' | 'password') {
  errors[key] = false
  errorMessage.value = ''
}

function notify(message: string) {
  toast.value = message
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.value = ''
  }, 2400)
}

function clearRegisterErrors() {
  registerErrors.username = false
  registerErrors.password = false
  registerErrors.confirmPassword = false
  registerMessage.value = ''
}

function openRegister(accountRole: 'farmer' | 'admin' = 'farmer') {
  clearRegisterErrors()
  registerForm.username = ''
  registerForm.displayName = ''
  registerForm.password = ''
  registerForm.confirmPassword = ''
  registerForm.role = accountRole
  registerPasswordVisible.value = false
  registerOpen.value = true
}

function closeRegister() {
  if (registerBusy.value) return
  registerOpen.value = false
  clearRegisterErrors()
}

async function submitRegister() {
  if (registerBusy.value) return
  clearRegisterErrors()

  const username = registerForm.username.trim()
  if (!username) {
    registerErrors.username = true
    registerMessage.value = '请输入注册账号。'
    return
  }
  if (registerForm.password.length < 6) {
    registerErrors.password = true
    registerMessage.value = '密码至少 6 位。'
    return
  }
  if (registerForm.password !== registerForm.confirmPassword) {
    registerErrors.confirmPassword = true
    registerMessage.value = '两次输入的密码不一致。'
    return
  }

  registerBusy.value = true
  try {
    await auth.register({
      username,
      displayName: registerForm.displayName.trim(),
      password: registerForm.password,
      confirmPassword: registerForm.confirmPassword,
      role: registerForm.role,
    })

    registerOpen.value = false
    notify('注册成功，已自动登录。')

    await enterWorkspace()
  } catch (e) {
    registerMessage.value = e instanceof ApiError
      ? e.message
      : '连不上服务器。检查一下网络，或者稍后重试。'
  } finally {
    registerBusy.value = false
  }
}

function persistRemember(username: string) {
  try {
    if (remember.value) localStorage.setItem(REMEMBER_KEY, username)
    else localStorage.removeItem(REMEMBER_KEY)
  } catch {
    notify('浏览器限制了本地存储，无法记住账号。')
  }
}

const passwordInput = ref<HTMLInputElement>()
const signedIn = ref(false)
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
async function enterWorkspace() {
  const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : ''
  const restricted = /^\/(admin|screen)(?:[/?]|$)/.test(redirect)
  const valid = redirect.startsWith('/') && !redirect.startsWith('//') && restricted === auth.isAdmin
  signedIn.value = true
  if (!reduced.matches) await new Promise(resolve => window.setTimeout(resolve, 360))
  await router.replace(valid ? redirect : auth.isAdmin ? '/screen' : '/overview')
}
function illuminate(e: PointerEvent) {
  if (reduced.matches || e.pointerType !== 'mouse') return
  const style = (e.currentTarget as HTMLElement).style
  style.setProperty('--beam-x', e.clientX + 'px')
  style.setProperty('--beam-y', e.clientY + 'px')
}

async function submitLogin() {
  if (busy.value) return
  clearErrors()

  const username = account.value.trim()
  if (!username) {
    errors.account = true
    errorMessage.value = '请输入账号或手机号。'
    accountInput.value?.focus()
    return
  }
  if (!password.value) {
    errors.password = true
    errorMessage.value = '请输入登录密码。'
    passwordInput.value?.focus()
    return
  }

  persistRemember(username)
  busy.value = true
  try {
    await auth.login(username, password.value)

    await enterWorkspace()
  } catch (e) {
    errorMessage.value = e instanceof ApiError
      ? e.message
      : '连不上服务器。检查一下网络，或者稍后重试。'
  } finally {
    busy.value = false
  }
}

onMounted(() => {
  try {
    const saved = localStorage.getItem(REMEMBER_KEY)
    if (saved) {
      account.value = saved
      remember.value = true
    }
  } catch {
    notify('浏览器限制了本地存储，无法记住账号。')
  }
})

onBeforeUnmount(() => {
  clearTimeout(toastTimer)
})
</script>

<template>
  <main class="login-scene" @pointermove="illuminate" :class="{ 'signed-in': signedIn }">
    <div class="scene-background" aria-hidden="true" />
    <div class="scene-tint" aria-hidden="true" />
    <div class="scene-vignette" aria-hidden="true" />

    <div class="water-light" aria-hidden="true"><i v-for="n in 3" :key="n" /></div>
    <section class="hero-content" aria-label="智慧鱼塘介绍">
      <header class="brand-lockup">
        <img src="/assets/aquaguard-mark.svg" class="brand-mark" alt="" />
        <div class="brand-name-wrap">
          <div class="brand-name">智慧鱼塘</div>
          <div class="brand-en">AquaGuard</div>
        </div>
        <span class="brand-divider" />
        <p class="brand-tagline">数字赋能渔业 <i>·</i> 智慧守护鱼塘</p>
      </header>

      <div class="hero-copy">
        <p class="hero-kicker">AQUACULTURE DIGITAL PLATFORM</p>
        <h1>让每一口塘，<br /><span>都有数据守护</span></h1>
        <div class="hero-features" aria-label="平台能力">
          <div class="feature-item">
            <span class="feature-icon">
              <svg viewBox="0 0 24 24">
                <path d="M12 2.8 20 6v5.6c0 5.2-3.4 8.4-8 10.6-4.6-2.2-8-5.4-8-10.6V6l8-3.2Z" />
                <path d="m8.2 12 2.4 2.4 5.2-5.2" />
              </svg>
            </span>
            <span>实时监测</span>
          </div>
          <span class="feature-separator" />
          <div class="feature-item">
            <span class="feature-icon">
              <svg viewBox="0 0 24 24">
                <path d="M3 19.5h18M5 16l4.3-4.3 3.1 2.4L19 7.5" />
                <path d="M15.5 7.5H19v3.5" />
              </svg>
            </span>
            <span>智能预警</span>
          </div>
          <span class="feature-separator" />
          <div class="feature-item">
            <span class="feature-icon">
              <svg viewBox="0 0 24 24">
                <path d="M19.7 4.2C12.1 4 6.1 6.7 4 12.2c-1.2 3.1.5 6.4 3.8 6.7 6.4.6 11.4-6.1 11.9-14.7Z" />
                <path d="M4.5 20c2.6-4.2 5.9-7.3 10-9.7" />
              </svg>
            </span>
            <span>绿色养殖</span>
          </div>
        </div>
      </div>

      <div class="data-float weather-float" aria-label="天气信息">
        <span class="sun-icon">
          <svg viewBox="0 0 32 32">
            <circle cx="16" cy="16" r="6" />
            <path d="M16 2v4M16 26v4M2 16h4M26 16h4M6.1 6.1 9 9M23 23l2.9 2.9M25.9 6.1 23 9M9 23l-2.9 2.9" />
          </svg>
        </span>
        <div><strong>24°C</strong><small>示例 · 晴&nbsp; 东南风 2 级</small></div>
      </div>

      <div class="data-float oxygen-float" aria-label="溶氧数据">
        <div class="float-label"><span class="status-dot" />溶氧含量 · 示例</div>
        <div class="oxygen-value">
          <svg viewBox="0 0 24 24">
            <path d="M12 2.5S5 10.1 5 15a7 7 0 0 0 14 0c0-4.9-7-12.5-7-12.5Z" />
            <path d="M9 15.5a3 3 0 0 0 3 3" />
          </svg>
          <strong>6.8</strong><small>mg/L</small><em>▲ 0.2</em>
        </div>
        <svg class="mini-chart" viewBox="0 0 180 28" preserveAspectRatio="none">
          <path d="M0 20 C9 20 10 7 19 13 S29 25 38 17 48 8 57 13 67 23 76 16 86 6 95 12 105 24 114 16 124 10 133 14 143 23 152 13 162 7 180 10" />
        </svg>
      </div>

      <div class="data-float water-float" aria-label="水质状态">
        <span class="water-alert-icon">✓</span>
        <div><strong>水质正常</strong><small><i />数据演示中</small></div>
      </div>

      <footer class="scene-footer">
        <span class="footer-emblem">
          <svg viewBox="0 0 32 32">
            <circle cx="16" cy="16" r="12" />
            <path d="M8 18h16M10 13c2-3 4-4 6-4s4 1 6 4M11 21c3 2 7 2 10 0M16 4v5" />
          </svg>
        </span>
        <span>智慧水利</span><b>·</b><span>数字乡村</span><b>·</b><span>生态发展</span>
      </footer>
    </section>

    <section class="auth-area" aria-label="账号登录">
      <div class="auth-orbit orbit-one" aria-hidden="true" />
      <div class="auth-orbit orbit-two" aria-hidden="true" />

      <div class="login-card" :class="{ 'is-busy': busy }" :aria-busy="busy">
        <div class="card-eyebrow"><span />AQUAGUARD ACCESS<span /></div>
        <div class="card-heading">
          <h2>欢迎登录</h2>
          <p>登录智慧鱼塘管理平台</p>
        </div>

        <form novalidate @submit.prevent="submitLogin">
          <label class="field-label" for="account">账号</label>
          <div class="input-shell" :class="{ 'has-error': errors.account }">
            <svg class="field-icon" viewBox="0 0 24 24">
              <circle cx="12" cy="8" r="3.5" />
              <path d="M5 20c.4-3.3 3.1-5.5 7-5.5s6.6 2.2 7 5.5" />
            </svg>
            <input
              id="account" :aria-invalid="errors.account"
              ref="accountInput"
              v-model.trim="account"
              autocomplete="username"
              placeholder="请输入账号 / 手机号"
              required
              @input="clearError('account')"
            />
          </div>

          <label class="field-label password-label" for="password">密码</label>
          <div class="input-shell" :class="{ 'has-error': errors.password }">
            <svg class="field-icon" viewBox="0 0 24 24">
              <rect x="5" y="10" width="14" height="11" rx="2" />
              <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" />
            </svg>
            <input
              id="password" ref="passwordInput" :aria-invalid="errors.password"
              v-model="password"
              :type="showPassword ? 'text' : 'password'"
              autocomplete="current-password"
              placeholder="请输入登录密码"
              required
              @input="clearError('password')"
            />
            <button
              class="password-toggle"
              type="button"
              :aria-label="showPassword ? '隐藏密码' : '显示密码'"
              :aria-pressed="showPassword"
              @click="showPassword = !showPassword"
            >
              <svg class="eye-open" viewBox="0 0 24 24">
                <path d="M2.5 12s3.3-6 9.5-6 9.5 6 9.5 6-3.3 6-9.5 6-9.5-6-9.5-6Z" />
                <circle cx="12" cy="12" r="2.5" />
              </svg>
              <svg class="eye-closed" viewBox="0 0 24 24">
                <path d="m3 3 18 18M10.6 6.2c.5-.1.9-.2 1.4-.2 6.2 0 9.5 6 9.5 6a14 14 0 0 1-3 3.5M6.2 6.7C3.8 8.2 2.5 12 2.5 12s3.3 6 9.5 6c.9 0 1.8-.2 2.5-.4" />
              </svg>
            </button>
          </div>

          <div class="form-options">
            <label class="remember-option">
              <input v-model="remember" type="checkbox" />
              <span class="custom-checkbox" />记住账号
            </label>
            <button type="button" class="text-link" @click="notify('请联系平台管理员重置登录密码。')">
              忘记密码？
            </button>
          </div>

          <p v-if="errorMessage" class="form-message is-visible" role="alert" aria-live="polite">
            {{ errorMessage }}
          </p>

          <button class="submit-button" type="submit" :disabled="busy">
            <span>{{ signedIn ? '✓ 登录成功' : busy ? '正在登录…' : '登 录' }}</span>
            <svg viewBox="0 0 24 24"><path d="M5 12h13M13 6l6 6-6 6" /></svg>
          </button>
        </form>

        <div class="other-login">
          <span></span><p>其他登录方式</p><span></span>
        </div>
        <button
          type="button"
          class="wechat-login"
          aria-label="微信登录"
          title="微信登录"
          @click="notify('微信登录需要配置微信开放平台授权。')"
        >
          <svg viewBox="0 0 32 32">
            <path d="M13.6 5.5c-6 0-10.8 3.8-10.8 8.6 0 2.7 1.5 5.1 4 6.7l-.9 3.4 3.8-1.9c1.2.3 2.5.5 3.9.5h.5a7 7 0 0 1-.5-2.5c0-4.3 4.2-7.8 9.3-7.8h.6c-.8-4-4.8-7-9.9-7Zm-3.7 6.2a1.2 1.2 0 1 1 0-2.4 1.2 1.2 0 0 1 0 2.4Zm7.2 0a1.2 1.2 0 1 1 0-2.4 1.2 1.2 0 0 1 0 2.4Z" />
            <path d="M28.9 20.2c0-3.6-3.7-6.5-8.2-6.5s-8.2 2.9-8.2 6.5 3.7 6.5 8.2 6.5c1 0 2-.2 2.9-.5l3 1.5-.7-2.7c1.9-1.2 3-2.9 3-4.8Zm-11-1.1a1 1 0 1 1 0-2 1 1 0 0 1 0 2Zm5.5 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z" />
          </svg>
        </button>
        <p class="register-line is-visible">
          还没有账号？
          <button type="button" class="text-link" @click="openRegister('farmer')">注册养殖户</button>
          <span class="register-sep">·</span>
          <button type="button" class="text-link" @click="openRegister('admin')">注册管理账号</button>
        </p>

        <div class="card-security">
          <svg viewBox="0 0 24 24">
            <path d="M12 2.5 20 6v5.5c0 5-3.4 8.2-8 10-4.6-1.8-8-5-8-10V6l8-3.5Z" />
            <path d="m8.5 12 2.3 2.3 4.7-4.7" />
          </svg>
          <span>安全连接</span><i>·</i><span>养殖信息独立保护</span>
        </div>
      </div>

      <p class="copyright">© 2026 AquaGuard <span>·</span> 智慧渔业 · 数字赋能</p>
    </section>

    <div v-if="registerOpen" class="register-overlay" @click.self="closeRegister">
      <section class="register-dialog" role="dialog" aria-modal="true" aria-labelledby="registerTitle">
        <button class="register-close" type="button" aria-label="关闭注册弹窗" @click="closeRegister">×</button>
        <div class="card-eyebrow"><span />AQUAGUARD REGISTER<span /></div>
        <div class="register-heading">
          <h2 id="registerTitle">{{ registerForm.role === 'admin' ? '创建管理账号' : '创建养殖户账号' }}</h2>
          <p>{{ registerForm.role === 'admin' ? '注册后进入平台管理端，登录时自动识别账号角色' : '注册后可查看与管理自己的塘口数据' }}</p>
        </div>

        <div class="role-switch register-role" role="tablist" aria-label="注册账号类型">
          <button
            type="button"
            class="role-option"
            :class="{ 'is-active': registerForm.role === 'farmer' }"
            role="tab"
            :aria-selected="registerForm.role === 'farmer'"
            @click="registerForm.role = 'farmer'"
          >
            养殖户账号
          </button>
          <button
            type="button"
            class="role-option"
            :class="{ 'is-active': registerForm.role === 'admin' }"
            role="tab"
            :aria-selected="registerForm.role === 'admin'"
            @click="registerForm.role = 'admin'"
          >
            管理账号
          </button>
        </div>

        <form novalidate @submit.prevent="submitRegister">
          <label class="field-label" for="registerUsername">账号</label>
          <div class="input-shell" :class="{ 'has-error': registerErrors.username }">
            <svg class="field-icon" viewBox="0 0 24 24">
              <circle cx="12" cy="8" r="3.5" />
              <path d="M5 20c.4-3.3 3.1-5.5 7-5.5s6.6 2.2 7 5.5" />
            </svg>
            <input
              id="registerUsername"
              v-model.trim="registerForm.username"
              autocomplete="username"
              placeholder="请输入账号"
              @input="clearRegisterErrors"
            />
          </div>

          <label class="field-label" for="registerDisplayName">显示名称</label>
          <div class="input-shell">
            <svg class="field-icon" viewBox="0 0 24 24">
              <circle cx="12" cy="8" r="3.5" />
              <path d="M5 20c.4-3.3 3.1-5.5 7-5.5s6.6 2.2 7 5.5" />
            </svg>
            <input
              id="registerDisplayName"
              v-model.trim="registerForm.displayName"
              autocomplete="nickname"
              placeholder="选填，显示在平台内"
            />
          </div>

          <label class="field-label password-label" for="registerPassword">密码</label>
          <div class="input-shell" :class="{ 'has-error': registerErrors.password }">
            <svg class="field-icon" viewBox="0 0 24 24">
              <rect x="5" y="10" width="14" height="11" rx="2" />
              <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" />
            </svg>
            <input
              id="registerPassword"
              v-model="registerForm.password"
              :type="registerPasswordVisible ? 'text' : 'password'"
              autocomplete="new-password"
              placeholder="至少 6 位密码"
              @input="clearRegisterErrors"
            />
            <button
              class="password-toggle"
              type="button"
              :aria-label="registerPasswordVisible ? '隐藏密码' : '显示密码'"
              :aria-pressed="registerPasswordVisible"
              @click="registerPasswordVisible = !registerPasswordVisible"
            >
              <svg class="eye-open" viewBox="0 0 24 24">
                <path d="M2.5 12s3.3-6 9.5-6 9.5 6 9.5 6-3.3 6-9.5 6-9.5-6-9.5-6Z" />
                <circle cx="12" cy="12" r="2.5" />
              </svg>
              <svg class="eye-closed" viewBox="0 0 24 24">
                <path d="m3 3 18 18M10.6 6.2c.5-.1.9-.2 1.4-.2 6.2 0 9.5 6 9.5 6a14 14 0 0 1-3 3.5M6.2 6.7C3.8 8.2 2.5 12 2.5 12s3.3 6 9.5 6c.9 0 1.8-.2 2.5-.4" />
              </svg>
            </button>
          </div>

          <label class="field-label password-label" for="registerConfirm">确认密码</label>
          <div class="input-shell" :class="{ 'has-error': registerErrors.confirmPassword }">
            <svg class="field-icon" viewBox="0 0 24 24">
              <rect x="5" y="10" width="14" height="11" rx="2" />
              <path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" />
              <path d="m9.4 15 1.8 1.8 3.4-3.6" />
            </svg>
            <input
              id="registerConfirm"
              v-model="registerForm.confirmPassword"
              :type="registerPasswordVisible ? 'text' : 'password'"
              autocomplete="new-password"
              placeholder="请再次输入密码"
              @input="clearRegisterErrors"
            />
          </div>

          <p v-if="registerMessage" class="form-message is-visible" role="alert" aria-live="polite">
            {{ registerMessage }}
          </p>

          <button class="submit-button" type="submit" :disabled="registerBusy">
            <span>{{ registerBusy ? '正在注册…' : '注 册' }}</span>
            <svg viewBox="0 0 24 24"><path d="M5 12h13M13 6l6 6-6 6" /></svg>
          </button>
        </form>
      </section>
    </div>

    <div v-if="toast" class="toast show" role="status" aria-live="polite">{{ toast }}</div>
  </main>
</template>

<style scoped src="../styles/login-v2.css"></style>

<style scoped>
/* 项目全局 .brand-mark 会给 img 加绿色方块底；设计稿要求纯 SVG 标识 */
.login-scene .brand-mark {
  display: block;
  background: none;
  border-radius: 0;
}

/* 生产构建压缩时会丢掉设计稿里的标准 backdrop-filter，这里补回 */
.login-scene .login-card {
  backdrop-filter: blur(17px) saturate(1.5);
}

.login-scene .data-float {
  backdrop-filter: blur(9px) saturate(1.3);
}

.register-role {
  margin-bottom: 16px;
}

.register-sep {
  margin: 0 4px;
  color: #8aa6b9;
}

@media (max-width: 780px) {
  .login-scene .login-card {
    backdrop-filter: blur(20px) saturate(1.5);
  }
}

.register-overlay {
  position: fixed;
  inset: 0;
  z-index: 20;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(5, 35, 58, 0.48);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
}

.register-dialog {
  width: min(100%, 430px);
  max-height: calc(100svh - 40px);
  overflow-y: auto;
  position: relative;
  padding: 28px 30px 26px;
  border-radius: 24px;
  border: 1px solid rgba(255, 255, 255, 0.78);
  background: linear-gradient(145deg, rgba(244, 251, 255, 0.94), rgba(224, 243, 255, 0.88));
  box-shadow: 0 24px 65px rgba(3, 44, 77, 0.3), inset 0 1px rgba(255, 255, 255, 0.86);
  backdrop-filter: blur(20px) saturate(1.5);
  -webkit-backdrop-filter: blur(20px) saturate(1.5);
}

.register-close {
  position: absolute;
  right: 14px;
  top: 12px;
  width: 30px;
  height: 30px;
  border: 0;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.58);
  color: #315c7b;
  font-size: 20px;
  line-height: 1;
}

.register-heading {
  text-align: center;
  margin: 16px 0 20px;
}

.register-heading h2 {
  margin: 0;
  color: #103f66;
  font-size: 22px;
  letter-spacing: 0.08em;
  font-weight: 800;
}

.register-heading p {
  margin: 7px 0 0;
  color: #5e7e99;
  font-size: 11px;
  letter-spacing: 0.06em;
}

.register-dialog .submit-button {
  margin-top: 20px;
}

@media (max-width: 420px) {
  .register-dialog {
    padding: 24px 18px 20px;
  }
}
</style>

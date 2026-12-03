<script setup lang="ts">
/* ==== AquaGuard · 实名认证 ====
 * 注册后必须先补齐身份信息才能使用其它功能。
 * 身份证只做格式校验（18 位 + 出生日期合法），认证信息仅用于账号核验。
 */
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { http } from '@/api/client'
import PondIllustration from '@/components/base/PondIllustration.vue'

const router = useRouter()
const auth = useAuthStore()

const form = reactive({ realName: '', idCard: '', phone: '' })
const errors = reactive({ realName: '', idCard: '', phone: '' })
const submitting = ref(false)
const message = ref('')

const canSubmit = computed(
  () => form.realName.trim().length >= 2 && form.idCard.trim().length === 18 && form.phone.trim().length === 11,
)

function validate() {
  errors.realName = /^[\u4e00-\u9fa5·]{2,20}$/.test(form.realName.trim()) ? '' : '请填写 2-20 个汉字的真实姓名'
  errors.idCard = /^\d{17}[\dXx]$/.test(form.idCard.trim()) ? '' : '身份证号应为 18 位'
  const birth = form.idCard.trim().slice(6, 14)
  if (!errors.idCard && !isValidDate(birth)) errors.idCard = '身份证号中的出生日期不合法'
  errors.phone = /^1[3-9]\d{9}$/.test(form.phone.trim()) ? '' : '手机号格式不正确'
  return !errors.realName && !errors.idCard && !errors.phone
}

function isValidDate(yyyymmdd: string) {
  if (!/^\d{8}$/.test(yyyymmdd)) return false
  const y = Number(yyyymmdd.slice(0, 4))
  const m = Number(yyyymmdd.slice(4, 6))
  const d = Number(yyyymmdd.slice(6, 8))
  const date = new Date(y, m - 1, d)
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d && y >= 1900
}

async function submit() {
  message.value = ''
  if (!validate()) return
  submitting.value = true
  try {
    await http.post('/auth/verify', {
      realName: form.realName.trim(),
      idCard: form.idCard.trim().toUpperCase(),
      phone: form.phone.trim(),
    })
    await auth.fetchMe()
    await router.replace(auth.isAdmin ? '/admin/overview' : '/dashboard')
  } catch (e) {
    message.value = (e as Error).message
  } finally {
    submitting.value = false
  }
}

async function logout() {
  await auth.logout()
  await router.replace('/login')
}
</script>

<template>
  <div class="verify-page">
    <div class="verify-card">
      <PondIllustration class="verify-art" :width="200" />
      <h1 class="verify-title">完善实名信息</h1>
      <p class="verify-sub">
        按监管要求，开通鱼塘监控前需要完成实名认证。信息仅用于身份核验，不会对外展示。
      </p>

      <div class="field">
        <span class="field-label">真实姓名</span>
        <input v-model="form.realName" class="input" maxlength="20" placeholder="请输入身份证上的姓名" />
        <span v-if="errors.realName" class="field-error">{{ errors.realName }}</span>
      </div>

      <div class="field">
        <span class="field-label">身份证号</span>
        <input v-model="form.idCard" class="input mono" maxlength="18" placeholder="18 位身份证号" />
        <span v-if="errors.idCard" class="field-error">{{ errors.idCard }}</span>
      </div>

      <div class="field">
        <span class="field-label">手机号</span>
        <input v-model="form.phone" class="input mono" maxlength="11" placeholder="11 位手机号" />
        <span v-if="errors.phone" class="field-error">{{ errors.phone }}</span>
      </div>

      <p v-if="message" class="verify-msg">{{ message }}</p>

      <button class="btn btn-primary verify-btn" :disabled="!canSubmit || submitting" @click="submit">
        <span v-if="submitting" class="spinner" />
        {{ submitting ? '提交中…' : '提交认证' }}
      </button>

      <div class="verify-foot">
        <span class="small muted">身份信息仅用于账号认证，平台不会对外展示</span>
        <button class="link" type="button" @click="logout">退出登录</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.verify-page {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 32px 16px;
  background: var(--bg, #f4f7f8);
}

.verify-card {
  width: 100%;
  max-width: 440px;
  padding: 32px 30px 26px;
  border-radius: 18px;
  background: var(--surface, #fff);
  border: 1px solid var(--border, #e3eaec);
  box-shadow: 0 18px 48px rgba(18, 101, 122, 0.08);
}

.verify-art {
  margin: -6px auto 4px;
}

.verify-title {
  margin: 0 0 8px;
  font-size: 19px;
  text-align: center;
  color: var(--ink, #0f2b32);
}

.verify-sub {
  margin: 0 0 22px;
  font-size: 12.5px;
  line-height: 1.7;
  text-align: center;
  color: var(--muted, #6b8189);
}

.field-error {
  margin-top: 4px;
  font-size: 11.5px;
  color: var(--danger, #c0392b);
}

.verify-msg {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--danger, #c0392b);
}

.verify-btn {
  width: 100%;
  justify-content: center;
  margin-top: 18px;
  height: 38px;
}

.verify-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 16px;
}
</style>

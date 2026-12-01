<script setup lang="ts">
/* ==== AquaGuard · 个人信息抽屉 ====
 * 点击侧栏底部用户卡片打开，展示脱敏后的实名信息。
 */
import { computed, onMounted, reactive, ref } from 'vue'
import { http } from '@/api/client'
import type { UserProfile } from '@/api/types'
import AppIcon from '@/components/base/AppIcon.vue'

const open = defineModel<boolean>({ default: false })

const profile = ref<UserProfile | null>(null)
const loading = ref(true)
const error = ref('')

const editing = ref(false)
const saving = ref(false)
const form = reactive({ realName: '', idCard: '', phone: '' })
const formError = ref('')

function startEdit() {
  // 编辑时填入完整值；身份证脱敏值无法还原，用完整值填充需重新获取
  form.realName = profile.value?.realName ?? ''
  form.idCard = ''
  form.phone = ''
  formError.value = ''
  editing.value = true
}

function cancelEdit() {
  editing.value = false
  formError.value = ''
}

function validName(v: string) { return /^[\u4e00-\u9fa5·]{2,20}$/.test(v.trim()) }
function validIdCard(v: string) { return /^\d{17}[\dXx]$/.test(v.trim()) }
function validPhone(v: string) { return /^1[3-9]\d{9}$/.test(v.trim()) }

async function saveEdit() {
  formError.value = ''
  if (!validName(form.realName)) { formError.value = '姓名需为 2-20 个汉字'; return }
  if (!form.idCard || !validIdCard(form.idCard)) { formError.value = '身份证号需为 18 位'; return }
  if (!form.phone || !validPhone(form.phone)) { formError.value = '手机号格式不正确'; return }
  saving.value = true
  try {
    await http.post('/auth/verify', {
      realName: form.realName.trim(),
      idCard: form.idCard.trim().toUpperCase(),
      phone: form.phone.trim(),
    })
    await load()
    editing.value = false
  } catch (e) {
    formError.value = (e as Error).message
  } finally {
    saving.value = false
  }
}

const initial = computed(() => (profile.value?.displayName || 'U').slice(0, 1).toUpperCase())
const roleLabel = computed(() => (profile.value?.role === 'admin' ? '平台管理员' : '养殖户'))

async function load() {
  loading.value = true
  error.value = ''
  try {
    profile.value = await http.get<UserProfile>('/auth/profile')
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}

function close() {
  open.value = false
}

onMounted(load)
</script>

<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="open" class="drawer-mask" @click.self="close">
        <aside class="profile-drawer" role="dialog" aria-label="个人信息">
          <div class="drawer-head">
            <div class="drawer-avatar">{{ initial }}</div>
            <div class="grow" style="min-width: 0">
              <div class="drawer-name">{{ profile?.displayName || '加载中…' }}</div>
              <div class="drawer-role">{{ roleLabel }}</div>
            </div>
            <button class="btn btn-ghost btn-sm" title="关闭" @click="close">
              <AppIcon name="close" :size="16" />
            </button>
          </div>

          <div v-if="loading" class="drawer-body">
            <div class="empty">正在加载个人信息…</div>
          </div>

          <div v-else-if="error" class="drawer-body">
            <div class="empty">{{ error }}</div>
          </div>

          <div v-else class="drawer-body">
            <div class="verify-badge" :data-tone="profile?.verified ? 'success' : 'warn'">
              <AppIcon :name="profile?.verified ? 'check' : 'clock'" :size="13" />
              {{ profile?.verified ? '已实名认证' : '未实名认证' }}
            </div>

            <dl class="profile-list">
              <div class="profile-row">
                <dt>登录账号</dt>
                <dd class="mono">{{ profile?.username }}</dd>
              </div>
              <div class="profile-row">
                <dt>真实姓名</dt>
                <dd>{{ profile?.realName || '—' }}</dd>
              </div>
              <div class="profile-row">
                <dt>身份证号</dt>
                <dd class="mono">{{ profile?.idCardMasked || '—' }}</dd>
              </div>
              <div class="profile-row">
                <dt>手机号</dt>
                <dd class="mono">{{ profile?.phoneMasked || '—' }}</dd>
              </div>
              <div class="profile-row">
                <dt>认证时间</dt>
                <dd>{{ profile?.verifiedAt ? formatTime(profile.verifiedAt) : '—' }}</dd>
              </div>
              <div v-if="profile?.demo" class="profile-row">
                <dt>账号类型</dt>
                <dd><span class="pill" data-tone="muted">演示账号</span></dd>
              </div>
            </dl>

            <p class="profile-note">
              身份证号与手机号已脱敏显示。信息仅用于平台身份核验。
            </p>

            <div v-if="!editing" class="profile-actions">
              <button class="btn btn-primary btn-sm" @click="startEdit">修改信息</button>
            </div>

            <div v-else class="profile-edit">
              <label class="field">
                <span class="field-label">真实姓名</span>
                <input v-model="form.realName" class="input" maxlength="20" placeholder="2-20 个汉字" />
              </label>
              <label class="field">
                <span class="field-label">身份证号</span>
                <input v-model="form.idCard" class="input mono" maxlength="18" placeholder="18 位身份证号" />
              </label>
              <label class="field">
                <span class="field-label">手机号</span>
                <input v-model="form.phone" class="input mono" maxlength="11" placeholder="11 位手机号" />
              </label>
              <p v-if="formError" class="field-error">{{ formError }}</p>
              <div class="row" style="gap: 8px; margin-top: 8px">
                <button class="btn" :disabled="saving" @click="cancelEdit">取消</button>
                <button class="btn btn-primary" :disabled="saving" @click="saveEdit">
                  <span v-if="saving" class="spinner" /> 保存
                </button>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>

<script lang="ts">
function formatTime(iso: string): string {
  if (!iso) return '—'
  return iso.replace('T', ' ').slice(0, 16)
}
</script>

<style scoped>
.drawer-mask {
  position: fixed;
  inset: 0;
  z-index: 200;
  background: rgba(15, 43, 50, 0.32);
  display: flex;
  justify-content: flex-end;
}

.profile-drawer {
  width: 340px;
  max-width: 88vw;
  height: 100%;
  background: var(--surface, #fff);
  box-shadow: -12px 0 40px rgba(0, 0, 0, 0.12);
  display: flex;
  flex-direction: column;
}

.drawer-head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 20px 20px 16px;
  border-bottom: 1px solid var(--border, #e3eaec);
}

.drawer-avatar {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  font-size: 18px;
  font-weight: 600;
  color: var(--on-primary, #fff);
  background: var(--primary, #12657a);
}

.drawer-name {
  font-size: 15px;
  font-weight: 600;
  color: var(--ink, #0f2b32);
}

.drawer-role {
  font-size: 12px;
  color: var(--muted, #6b8189);
}

.drawer-body {
  flex: 1;
  padding: 18px 20px;
  overflow-y: auto;
}

.verify-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 26px;
  padding: 0 12px;
  border-radius: 999px;
  font-size: 12px;
  margin-bottom: 16px;
}

.verify-badge[data-tone='success'] {
  color: var(--success, #1e8a4c);
  background: var(--success-soft, rgba(30, 138, 76, 0.12));
}

.verify-badge[data-tone='warn'] {
  color: var(--warning, #b7791f);
  background: var(--warning-soft, rgba(183, 121, 31, 0.12));
}

.profile-list {
  margin: 0;
}

.profile-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 11px 0;
  border-bottom: 1px dashed var(--border, #e3eaec);
}

.profile-row dt {
  flex: 0 0 auto;
  font-size: 12.5px;
  color: var(--muted, #6b8189);
}

.profile-row dd {
  margin: 0;
  font-size: 13px;
  text-align: right;
  color: var(--ink, #0f2b32);
}

.profile-actions {
  margin-top: 16px;
}

.profile-edit {
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px dashed var(--border, #e3eaec);
}

.field-error {
  font-size: 11.5px;
  color: var(--danger, #c0392b);
}

.profile-note {
  margin: 16px 0 0;
  font-size: 11.5px;
  line-height: 1.6;
  color: var(--muted, #6b8189);
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.18s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>

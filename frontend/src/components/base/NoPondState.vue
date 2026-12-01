<script setup lang="ts">
/* ==== AquaGuard · 无塘口空状态 ====
 * 新账号还没建塘时，监控类页面不该一直显示"正在连接鱼塘"，
 * 这里统一给出明确说明 + 去申请/查看进度的入口。
 */
import { computed, onMounted, ref } from 'vue'
import { applyApi } from '@/api/farm'
import { dateTime } from '@/utils/format'
import type { PondApply } from '@/api/types'
import AppIcon from './AppIcon.vue'
import PondIllustration from './PondIllustration.vue'

const pendingApply = ref<PondApply | null>(null)
const checked = ref(false)

const isPending = computed(() => pendingApply.value !== null)

onMounted(async () => {
  try {
    const list = await applyApi.mine()
    pendingApply.value =
      (list || []).find((item) => item.status === 'pending' && item.applyType === 'create') ?? null
  } catch {
    pendingApply.value = null
  } finally {
    checked.value = true
  }
})
</script>

<template>
  <div class="no-pond card">
    <PondIllustration class="no-pond-art" :width="248" />
    <div class="no-pond-badge" :data-tone="isPending ? 'warn' : 'info'">
      <AppIcon :name="isPending ? 'clock' : 'waves'" :size="13" />
      <span>{{ isPending ? '等待审核' : '尚未开通' }}</span>
    </div>

    <h3 class="no-pond-title">{{ isPending ? '建塘申请审核中' : '还没有鱼塘' }}</h3>

    <p v-if="isPending" class="no-pond-desc">
      申请已提交，管理员通过后会自动开通并开始采集，无需重复提交。
    </p>
    <p v-else-if="checked" class="no-pond-desc">
      申请建塘并通过审核后，这里会显示溶氧、水温、pH 等实时数据。
    </p>
    <p v-else class="no-pond-desc">正在检查塘口…</p>

    <router-link class="btn btn-primary no-pond-btn" to="/pond-apply">
      {{ isPending ? '查看申请状态' : '去申请鱼塘' }}
    </router-link>

    <p v-if="isPending" class="no-pond-foot">
      申请时间：{{ pendingApply?.applyTime ? dateTime(pendingApply.applyTime) : '—' }}
      <span v-if="pendingApply?.pondName">· {{ pendingApply.pondName }}</span>
    </p>
  </div>
</template>

<style scoped>
.no-pond {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 56px 24px 48px;
}

.no-pond-art {
  margin: -8px auto 6px;
}

.no-pond-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 24px;
  padding: 0 10px;
  border-radius: 999px;
  margin-bottom: 14px;
  font-size: 11.5px;
  background: var(--surface-3);
  color: var(--ink-2);
}

.no-pond-badge[data-tone='info'] {
  background: rgba(18, 101, 122, 0.1);
  color: var(--brand, #12657a);
}

.no-pond-badge[data-tone='warn'] {
  background: rgba(217, 150, 15, 0.14);
  color: #b4790b;
}

.no-pond-title {
  margin: 0 0 8px;
  font-size: 17px;
  font-weight: 600;
  color: var(--ink);
}

.no-pond-desc {
  margin: 0 0 22px;
  max-width: 420px;
  font-size: 13px;
  line-height: 1.7;
  color: var(--muted);
}

.no-pond-btn {
  min-width: 132px;
  justify-content: center;
}

.no-pond-foot {
  margin: 16px 0 0;
  font-size: 11.5px;
  color: var(--muted);
}
</style>

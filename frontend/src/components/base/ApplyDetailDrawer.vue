<script setup lang="ts">
import { computed } from 'vue'
import type { PondApply } from '@/api/types'
import { dateTime, num } from '@/utils/format'
import { pondLifecycleLabel } from '@/utils/pondLifecycle'
import DetailDrawer from './DetailDrawer.vue'

const props = defineProps<{ apply: PondApply | null }>()
const emit = defineEmits<{ close: [] }>()

const tone = computed(() => {
  if (props.apply?.status === 'approved') return 'success'
  if (props.apply?.status === 'rejected') return 'danger'
  return 'warning'
})
</script>

<template>
  <DetailDrawer
    :open="Boolean(apply)"
    :title="apply?.pondName || `鱼塘 #${apply?.pondId ?? ''}`"
    :subtitle="apply?.applyTypeDesc"
    width="520px"
    @close="emit('close')"
  >
    <template v-if="apply">
      <div class="apply-summary">
        <span class="pill" :data-tone="tone">{{ apply.statusDesc }}</span>
        <span class="small muted">提交于 {{ dateTime(apply.applyTime) }}</span>
      </div>

      <section class="detail-block">
        <div class="block-label">申请信息</div>
        <div class="kv-grid">
          <div><span>申请类型</span><strong>{{ apply.applyTypeDesc }}</strong></div>
          <div><span>申请人</span><strong>{{ apply.applyBy }}</strong></div>
          <div><span>申请时间</span><strong>{{ dateTime(apply.applyTime) }}</strong></div>
          <div><span>审批人</span><strong>{{ apply.reviewBy || '待分配' }}</strong></div>
          <div v-if="apply.reviewTime"><span>审批时间</span><strong>{{ dateTime(apply.reviewTime) }}</strong></div>
          <div><span>生命周期</span><strong>{{ pondLifecycleLabel(apply.lifecycle) }}</strong></div>
        </div>
      </section>

      <section class="detail-block">
        <div class="block-label">申请说明</div>
        <p class="body-text">{{ apply.reason || '申请人未填写补充说明。' }}</p>
      </section>

      <section class="detail-block">
        <div class="block-label">塘口档案</div>
        <div class="kv-grid">
          <div><span>地区</span><strong>{{ apply.addressRegion || '—' }}</strong></div>
          <div><span>水面面积</span><strong>{{ apply.areaMu == null ? '—' : `${num(apply.areaMu, 1)} 亩` }}</strong></div>
          <div><span>养殖品种</span><strong>{{ apply.species || '—' }}</strong></div>
          <div><span>养殖模式</span><strong>{{ apply.cultureMode || '—' }}</strong></div>
        </div>
      </section>

      <section v-if="apply.reviewNote" class="detail-block">
        <div class="block-label">审批意见</div>
        <p class="body-text review-note">{{ apply.reviewNote }}</p>
      </section>
    </template>

    <template #footer>
      <button class="btn" @click="emit('close')">关闭</button>
    </template>
  </DetailDrawer>
</template>

<style scoped>
.apply-summary {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 4px;
}

.detail-block {
  padding: 17px 0;
  border-bottom: 1px solid var(--border);
}

.detail-block:last-child {
  border-bottom: none;
}

.block-label {
  margin-bottom: 10px;
  font-size: 12px;
  font-weight: 650;
  color: var(--ink-2);
  letter-spacing: 0.04em;
}

.body-text {
  margin: 0;
  line-height: 1.7;
  color: var(--ink);
}

.review-note {
  padding: 12px 14px;
  border-radius: 10px;
  background: var(--surface-2);
  border-left: 3px solid var(--warning, #d99a2b);
}

.kv-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.kv-grid div {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 13px;
}

.kv-grid span { color: var(--ink-2); }
.kv-grid strong { color: var(--ink); font-weight: 550; }
</style>

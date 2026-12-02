<script setup lang="ts">
/* ==== AquaGuard · 管理端塘口详情 ====
 * 审批页和塘口清册共用：点一行就能看到申请理由 + 塘口档案 + 运行状态 + 最近告警。
 */
import { computed, ref, watch } from 'vue'
import { adminApi } from '@/api/admin'
import type { AdminPondDetail, PondApply } from '@/api/types'
import { dateTime, num } from '@/utils/format'
import AppIcon from '@/components/base/AppIcon.vue'

const props = defineProps<{
  pondId: number | null
  /** 从审批页打开时带上申请单，会额外显示"申请信息"区块 */
  apply?: PondApply | null
}>()

const emit = defineEmits<{ 'update:pondId': [value: number | null] }>()

const detail = ref<AdminPondDetail | null>(null)
const loading = ref(false)
const error = ref('')

// 建塘申请可能还没生成塘口（pondId 为空），此时只展示申请信息
const open = computed(() => props.pondId !== null || Boolean(props.apply))

const lifecycleText: Record<string, string> = {
  draft: '审核中',
  active: '在养',
  dispose_pending: '弃置审核中',
  closed: '已弃置',
  rejected: '已驳回',
}

function close() {
  emit('update:pondId', null)
}

async function load() {
  if (props.pondId === null) {
    detail.value = null
    return
  }
  loading.value = true
  error.value = ''
  try {
    detail.value = await adminApi.pond(props.pondId)
  } catch (e) {
    error.value = (e as Error).message
    detail.value = null
  } finally {
    loading.value = false
  }
}

watch(() => props.pondId, load, { immediate: true })
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="mask" @click.self="close">
      <div class="sheet">
        <div class="sheet-head">
          <div class="grow">
            <div class="sheet-title">
              {{ detail?.pondName || apply?.pondName || (loading ? '加载中…' : '塘口详情') }}
              <span v-if="detail" class="tag">{{ lifecycleText[detail.lifecycle || ''] || detail.lifecycle }}</span>
            </div>
            <div class="sheet-sub">
              <template v-if="detail">
                归属 {{ detail.ownerName || '未归属' }}
                <span v-if="detail.ownerUsername" class="muted">（{{ detail.ownerUsername }}）</span>
              </template>
              <template v-else-if="apply">归属 {{ apply.ownerName || '—' }}</template>
            </div>
          </div>
          <button class="btn btn-ghost btn-sm" title="关闭" @click="close">
            <AppIcon name="close" :size="14" />
          </button>
        </div>

        <div class="sheet-body">
          <p v-if="error" class="err">{{ error }}</p>

          <!-- 申请信息 -->
          <section v-if="apply" class="block">
            <div class="block-title">申请信息</div>
            <div class="grid">
              <div class="item"><span>申请类型</span><strong>{{ apply.applyTypeDesc }}</strong></div>
              <div class="item"><span>当前状态</span><strong>{{ apply.statusDesc }}</strong></div>
              <div class="item"><span>申请人</span><strong>{{ apply.applyBy }}</strong></div>
              <div class="item"><span>申请时间</span><strong>{{ dateTime(apply.applyTime) }}</strong></div>
              <div v-if="apply.reviewBy" class="item"><span>审批人</span><strong>{{ apply.reviewBy }}</strong></div>
              <div v-if="apply.reviewTime" class="item"><span>审批时间</span><strong>{{ dateTime(apply.reviewTime) }}</strong></div>
            </div>
            <div class="reason">
              <div class="reason-label">申请理由</div>
              <p>{{ apply.reason || '（未填写）' }}</p>
            </div>
            <div v-if="apply.reviewNote" class="reason review">
              <div class="reason-label">审批意见</div>
              <p>{{ apply.reviewNote }}</p>
            </div>
          </section>

          <!-- 塘口档案 -->
          <section v-if="detail" class="block">
            <div class="block-title">塘口档案</div>
            <div class="grid">
              <div class="item"><span>所属地区</span><strong>{{ detail.addressRegion || '—' }}</strong></div>
              <div class="item"><span>详细地址</span><strong>{{ detail.addressDetail || '—' }}</strong></div>
              <div class="item"><span>水面面积</span><strong>{{ detail.areaMu ?? '—' }} 亩</strong></div>
              <div class="item"><span>平均水深</span><strong>{{ detail.avgDepth ?? '—' }} 米</strong></div>
              <div class="item"><span>养殖模式</span><strong>{{ detail.cultureMode || '—' }}</strong></div>
              <div class="item"><span>水源</span><strong>{{ detail.waterSource || '—' }}</strong></div>
              <div class="item"><span>养殖品种</span><strong>{{ detail.species || '—' }}</strong></div>
              <div class="item"><span>放养数量</span><strong>{{ detail.fryCount ?? '—' }} 尾</strong></div>
              <div class="item"><span>放养日期</span><strong>{{ detail.stockingDate || '—' }}</strong></div>
              <div class="item"><span>负责人</span><strong>{{ detail.manager || '—' }}</strong></div>
            </div>
          </section>

          <!-- 运行状态 -->
          <section v-if="detail" class="block">
            <div class="block-title">运行状态</div>
            <div v-if="detail.runtime" class="grid">
              <div class="item"><span>当前溶氧</span><strong class="mono">{{ num(detail.runtime.doValue) }} mg/L</strong></div>
              <div class="item"><span>水温</span><strong class="mono">{{ num(detail.runtime.temperature) }} ℃</strong></div>
              <div class="item"><span>pH</span><strong class="mono">{{ num(detail.runtime.ph) }}</strong></div>
              <div class="item"><span>增氧机</span><strong>{{ detail.runtime.aeratorOn ? '运行中' : '已停机' }}</strong></div>
            </div>
            <p v-else class="small muted">该塘口当前没有运行中的采集引擎（审核中或已弃置）。</p>
          </section>

          <!-- 最近告警 -->
          <section v-if="detail" class="block">
            <div class="block-title">最近告警</div>
            <ul v-if="detail.alerts?.length" class="alerts">
              <li v-for="alert in detail.alerts.slice(0, 5)" :key="alert.id">
                <span class="pill" :data-tone="alert.level === 'urgent' ? 'danger' : alert.level === 'warn' ? 'warning' : 'muted'">
                  {{ alert.levelDesc }}
                </span>
                <span class="grow">{{ alert.message }}</span>
                <span class="mono small muted">{{ dateTime(alert.pondTime) }}</span>
              </li>
            </ul>
            <p v-else class="small muted">该塘口暂无告警记录。</p>
          </section>

          <p v-if="loading && !detail" class="small muted">正在加载…</p>
        </div>

        <div class="sheet-foot">
          <button class="btn" @click="close">关闭</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.mask {
  position: fixed;
  inset: 0;
  background: rgba(13, 43, 49, 0.36);
  display: grid;
  place-items: center;
  z-index: 220;
  padding: 20px;
}

.sheet {
  width: 620px;
  max-width: 100%;
  max-height: calc(100vh - 60px);
  display: flex;
  flex-direction: column;
  border-radius: var(--radius);
  background: var(--surface);
  border: 1px solid var(--border);
  box-shadow: 0 24px 64px rgba(15, 43, 50, 0.26);
}

.sheet-head {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 16px 20px 12px;
  border-bottom: 1px solid var(--border);
}

.sheet-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 600;
  color: var(--ink);
}

.sheet-sub {
  margin-top: 3px;
  font-size: 12px;
  color: var(--ink-2);
}

.sheet-body {
  padding: 14px 20px;
  overflow-y: auto;
}

.block + .block {
  margin-top: 16px;
}

.block-title {
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.5px;
  color: var(--muted);
  margin-bottom: 8px;
}

.grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 18px;
}

.item {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  padding: 6px 10px;
  border-radius: var(--radius-sm);
  background: var(--surface-2, #f6fafb);
  font-size: 12.5px;
}

.item span {
  color: var(--muted);
  flex: 0 0 auto;
}

.item strong {
  color: var(--ink);
  font-weight: 500;
  text-align: right;
  overflow-wrap: anywhere;
}

.reason {
  margin-top: 10px;
  padding: 9px 11px;
  border-radius: var(--radius-sm);
  background: var(--warning-soft);
}

.reason.review {
  background: var(--primary-soft);
}

.reason-label {
  font-size: 11px;
  color: var(--muted);
  margin-bottom: 3px;
}

.reason p {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--ink);
}

.alerts {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.alerts li {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--ink-2);
}

.err {
  margin: 0 0 10px;
  font-size: 12.5px;
  color: var(--danger);
}

.sheet-foot {
  display: flex;
  justify-content: flex-end;
  padding: 10px 20px 14px;
  border-top: 1px solid var(--border);
}

.mono {
  font-family: 'JetBrains Mono', monospace;
}

@media (max-width: 720px) {
  .grid {
    grid-template-columns: 1fr;
  }
}
</style>

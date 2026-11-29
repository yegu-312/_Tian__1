<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useUiStore } from '@/stores/ui'
import { adminApi } from '@/api/admin'
import type { AdminStats, Alert } from '@/api/types'
import { alertTone, dateTime, num } from '@/utils/format'
import AppIcon from '@/components/base/AppIcon.vue'

const ui = useUiStore()
const loading = ref(false)
const stats = ref<AdminStats | null>(null)
const alerts = ref<Alert[]>([])
const pending = ref(0)

async function load() {
  loading.value = true
  try {
    const [statsData, alertPage, pendingData] = await Promise.all([
      adminApi.stats(),
      adminApi.alerts({ page: 1, size: 6 }),
      adminApi.pendingCount(),
    ])
    stats.value = statsData
    alerts.value = alertPage.records
    pending.value = pendingData.count
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="page">
    <div class="grid grid-4">
      <article class="stat">
        <div class="stat-label"><AppIcon name="grid" :size="13" /> 鱼塘总数</div>
        <div class="stat-value">{{ num(stats?.pondTotal, 0) }}</div>
        <div class="stat-hint">
          <span class="pill" data-tone="success">在养 {{ stats?.pondActive ?? 0 }}</span>
          <span class="pill" data-tone="muted">关闭 {{ stats?.pondClosed ?? 0 }}</span>
        </div>
      </article>

      <article class="stat">
        <div class="stat-label"><AppIcon name="users" :size="13" /> 账号总数</div>
        <div class="stat-value">{{ num(stats?.userTotal, 0) }}</div>
        <div class="stat-hint"><span class="small muted">含管理员与养殖户</span></div>
      </article>

      <article class="stat">
        <div class="stat-label"><AppIcon name="check" :size="13" /> 待审批</div>
        <div class="stat-value">{{ pending }}</div>
        <div class="stat-hint">
          <router-link to="/admin/applies" class="small" style="color: var(--primary-strong)">
            去处理审批 →
          </router-link>
        </div>
      </article>

      <article class="stat">
        <div class="stat-label"><AppIcon name="waves" :size="13" /> 养殖水面</div>
        <div class="stat-value">
          {{ num(stats?.pondArea, 1) }}<span class="stat-unit">亩</span>
        </div>
        <div class="stat-hint"><span class="small muted">按已填写面积的塘口累计</span></div>
      </article>
    </div>

    <section class="card">
      <div class="card-head">
        <div class="card-title">最近告警</div>
        <router-link to="/admin/alerts" class="btn btn-ghost btn-sm">全部告警</router-link>
      </div>
      <div class="card-body flush">
        <div v-if="!alerts.length" class="empty">{{ loading ? '加载中…' : '暂无告警' }}</div>
        <div v-else class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>级别</th>
                <th>鱼塘</th>
                <th>内容</th>
                <th>溶氧</th>
                <th>鱼塘时间</th>
                <th>状态</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="alert in alerts" :key="alert.id">
                <td>
                  <span class="pill" :data-tone="alertTone(alert.level)">
                    {{ alert.levelDesc }}
                  </span>
                </td>
                <td>#{{ alert.pondId }}</td>
                <td style="max-width: 360px">{{ alert.message }}</td>
                <td class="num">{{ num(alert.doValue) }}</td>
                <td class="num">{{ dateTime(alert.pondTime) }}</td>
                <td><span class="tag">{{ alert.statusDesc }}</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <div class="grid grid-3">
      <router-link to="/admin/users" class="card shortcut">
        <div class="card-body">
          <AppIcon name="users" :size="18" />
          <div class="strong">用户管理</div>
          <div class="small muted">查看账号、归属鱼塘与启停状态</div>
        </div>
      </router-link>
      <router-link to="/admin/notices" class="card shortcut">
        <div class="card-body">
          <AppIcon name="megaphone" :size="18" />
          <div class="strong">公告通知</div>
          <div class="small muted">发布养殖户可见的公告</div>
        </div>
      </router-link>
      <router-link to="/screen" class="card shortcut">
        <div class="card-body">
          <AppIcon name="monitor" :size="18" />
          <div class="strong">数据大屏</div>
          <div class="small muted">全平台塘口一屏总览</div>
        </div>
      </router-link>
    </div>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.shortcut {
  display: block;
  transition: border-color 0.15s, transform 0.15s;
}

.shortcut:hover {
  border-color: var(--primary);
  transform: translateY(-1px);
}

.shortcut .card-body {
  display: flex;
  flex-direction: column;
  gap: 4px;
  color: var(--ink-2);
}

.shortcut .card-body svg {
  color: var(--primary);
  margin-bottom: 6px;
}
</style>

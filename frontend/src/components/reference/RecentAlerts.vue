<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'

const router = useRouter()

interface AlertItem {
  id: number
  type: 'urgent' | 'warning' | 'info'
  title: string
  time: string
  badge: string
}

const alerts = ref<AlertItem[]>([
  {
    id: 1,
    type: 'urgent',
    title: '一号塘 溶氧偏低',
    time: '20:10',
    badge: '紧急'
  },
  {
    id: 2,
    type: 'warning',
    title: '二号塘 水质异常',
    time: '19:45',
    badge: '预警'
  },
  {
    id: 3,
    type: 'info',
    title: '三号塘 设备离线',
    time: '18:30',
    badge: '提示'
  }
])

function getAlertColor(type: AlertItem['type']) {
  switch (type) {
    case 'urgent': return 'var(--danger)'
    case 'warning': return 'var(--warning)'
    case 'info': return 'var(--cyan)'
    default: return 'var(--info)'
  }
}

function getAlertBgColor(type: AlertItem['type']) {
  switch (type) {
    case 'urgent': return 'rgba(230, 94, 99, 0.12)'
    case 'warning': return 'rgba(232, 162, 58, 0.12)'
    case 'info': return 'rgba(34, 190, 208, 0.12)'
    default: return 'rgba(39, 143, 225, 0.12)'
  }
}

function getAlertIcon(type: AlertItem['type']) {
  switch (type) {
    case 'urgent': return '/assets/icons/alert.svg'
    case 'warning': return '/assets/icons/warning.svg'
    case 'info': return '/assets/icons/info.svg'
    default: return '/assets/icons/info.svg'
  }
}

function viewAllAlerts() {
  router.push('/alerts')
}
</script>

<template>
  <div class="alerts-card glass-card">
    <div class="alerts-header">
      <div class="alerts-title">
        <img src="/assets/icons/bell.svg" alt="告警" class="title-icon" width="20" height="20" />
        <h3>最新告警</h3>
      </div>

      <button class="view-all-btn" @click="viewAllAlerts">
        更多 >
      </button>
    </div>

    <div class="alerts-body">
      <div v-if="alerts.length === 0" class="empty-alerts">
        <div class="empty-icon">
          <img src="/assets/icons/check-circle.svg" alt="无告警" width="48" height="48" />
        </div>
        <div class="empty-text">当前没有告警</div>
      </div>

      <div v-else class="alerts-list">
        <div v-for="alert in alerts" :key="alert.id" class="alert-item">
          <div class="alert-icon">
            <img :src="getAlertIcon(alert.type)" :alt="alert.badge" width="16" height="16" />
          </div>

          <div class="alert-content">
            <div class="alert-title">{{ alert.title }}</div>
            <div class="alert-time">{{ alert.time }}</div>
          </div>

          <div
            class="alert-badge"
            :style="{
              color: getAlertColor(alert.type),
              background: getAlertBgColor(alert.type)
            }"
          >
            {{ alert.badge }}
          </div>
        </div>
      </div>
    </div>

    <div class="alerts-footer">
      <div class="alert-stats">
        <div class="stat-item">
          <div class="stat-value">{{ alerts.filter(a => a.type === 'urgent').length }}</div>
          <div class="stat-label">紧急</div>
        </div>
        <div class="stat-item">
          <div class="stat-value">{{ alerts.filter(a => a.type === 'warning').length }}</div>
          <div class="stat-label">预警</div>
        </div>
        <div class="stat-item">
          <div class="stat-value">{{ alerts.filter(a => a.type === 'info').length }}</div>
          <div class="stat-label">提示</div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.alerts-card {
  display: flex;
  flex-direction: column;
  height: 100%;
  border-radius: var(--radius);
  padding: 24px;
  backdrop-filter: blur(14px) saturate(125%);
}

.alerts-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
}

.alerts-title {
  display: flex;
  align-items: center;
  gap: 10px;
}

.title-icon {
  color: var(--danger);
}

.alerts-title h3 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--ink);
}

.view-all-btn {
  padding: 6px 0;
  border: none;
  background: transparent;
  color: var(--primary-strong);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: color var(--transition-fast);
}

.view-all-btn:hover {
  color: var(--primary);
}

.alerts-body {
  flex: 1;
  min-height: 0;
}

.empty-alerts {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  padding: 40px 20px;
  text-align: center;
}

.empty-icon {
  margin-bottom: 16px;
  opacity: 0.5;
}

.empty-text {
  font-size: 14px;
  color: var(--muted);
}

.alerts-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.alert-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px;
  background: var(--glass);
  border: 1px solid var(--glass-border);
  border-radius: var(--radius);
  transition: background var(--transition-fast), border-color var(--transition-fast);
}

.alert-item:hover {
  background: var(--glass-strong);
  border-color: var(--primary-soft);
}

.alert-icon {
  flex-shrink: 0;
}

.alert-content {
  flex: 1;
  min-width: 0;
}

.alert-title {
  font-size: 15px;
  font-weight: 500;
  color: var(--ink);
  margin-bottom: 4px;
  line-height: 1.3;
}

.alert-time {
  font-size: 13px;
  color: var(--muted);
}

.alert-badge {
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  text-align: center;
  white-space: nowrap;
  flex-shrink: 0;
}

.alerts-footer {
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid var(--border);
}

.alert-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
}

.stat-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 12px;
  background: var(--sky-50);
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
}

.stat-value {
  font-size: 20px;
  font-weight: 700;
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}

.stat-label {
  font-size: 13px;
  color: var(--muted);
  text-align: center;
}

@media (max-width: 768px) {
  .alerts-card {
    padding: 20px;
  }

  .alert-stats {
    grid-template-columns: 1fr;
  }
}
</style>

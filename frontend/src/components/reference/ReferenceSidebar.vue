<script setup lang="ts">
import { computed } from 'vue'
import type { MenuItem } from '@/router/menu'

interface Props {
  items: MenuItem[]
  activePath?: string
  collapsed?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  activePath: '',
  collapsed: false,
})

const emit = defineEmits<{
  'item-click': [item: MenuItem]
  'toggle-collapse': []
}>()

const groups = computed(() => {
  const map = new Map<string, MenuItem[]>()
  for (const item of props.items) {
    const key = item.group ?? '导航'
    const list = map.get(key) ?? []
    list.push(item)
    map.set(key, list)
  }
  return [...map.entries()].map(([title, list]) => ({ title, list }))
})

function isActive(path: string) {
  return props.activePath === path
}

function badgeText(badge: number) {
  return badge > 99 ? '99+' : String(badge)
}

// 参考图设计中的分组映射
const groupLabels = {
  '监控': '监控中心',
  '控制': '设备控制',
  '塘口': '管理配置',
  '运维': '系统设置',
} as const
</script>

<template>
  <aside class="reference-sidebar" :class="{ 'is-collapsed': collapsed }">
    <!-- 品牌标识 -->
    <div class="brand">
      <div class="brand-mark">
        <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M5 17c4.5-6 9-8 12.5-8 2.8 0 5.2 1.2 7 3.2-1.8 5-5.6 8.3-10.6 8.3-3.3 0-6.3-1.2-8.9-3.5Z" fill="#168FDB" opacity="0.15" />
          <path d="M6 17.2c4.2-5.4 8.4-7.4 11.6-7.4 2.6 0 4.8 1 6.5 2.8" stroke="#168FDB" stroke-width="2" stroke-linecap="round" />
          <path d="M24.6 12.4 28 10.2v10.6l-3.4-2.2" fill="#168FDB" opacity="0.55" />
          <circle cx="13" cy="16.4" r="1.1" fill="#168FDB" />
          <path d="M5 23.4c2.4-1.4 4.8-1.4 7.2 0s4.8 1.4 7.2 0 4.8-1.4 7.2 0" stroke="#168FDB" stroke-width="1.8" stroke-linecap="round" opacity="0.5" />
        </svg>
      </div>
      <div v-if="!collapsed" class="brand-text">
        <div class="brand-name">AquaGuard</div>
        <div class="brand-sub">智慧鱼塘</div>
      </div>
    </div>

    <!-- 导航菜单 -->
    <nav class="nav">
      <section v-for="group in groups" :key="group.title" class="group">
        <div v-if="!collapsed" class="group-title">{{ groupLabels[group.title as keyof typeof groupLabels] || group.title }}</div>
        <button
          v-for="item in group.list"
          :key="item.path"
          type="button"
          class="nav-item"
          :class="{ 'is-active': isActive(item.path), 'is-collapsed': collapsed }"
          :title="collapsed ? item.label : undefined"
          @click="emit('item-click', item)"
        >
          <div class="nav-icon-wrapper">
            <img
              v-if="!collapsed"
              :src="`/assets/icons/${item.icon}.svg`"
              :alt="item.label"
              class="nav-icon-svg"
              width="18"
              height="18"
            />
            <AppIcon v-else class="nav-icon" :name="item.icon" :size="20" />
          </div>
          <span v-if="!collapsed" class="nav-label">{{ item.label }}</span>
          <div v-if="item.badge && item.badge > 0" class="nav-badge">
            {{ badgeText(item.badge) }}
          </div>
          <AppIcon v-if="!collapsed && isActive(item.path)" name="chevron-right" class="nav-chevron" :size="14" />
        </button>
      </section>
    </nav>

    <!-- 参考图侧边栏宣传卡 -->
    <div v-if="!collapsed" class="sidebar-promo">
      <div class="promo-content">
        <img
          src="/assets/sidebar/sidebar-promo-card.webp"
          alt="让每一口塘 都有数据守护"
          class="promo-image"
          @error="e => e.target.style.display = 'none'"
        />
        <div class="promo-overlay">
          <div class="promo-text">
            <div class="promo-title">让每一口塘</div>
            <div class="promo-subtitle">都有数据守护</div>
          </div>
        </div>
      </div>
    </div>

    <!-- 收起按钮 -->
    <button type="button" class="collapse-btn" @click="emit('toggle-collapse')">
      <AppIcon :name="collapsed ? 'chevron-right' : 'chevron-down'" :size="16" class="collapse-icon" />
      <span v-if="!collapsed">收起</span>
    </button>
  </aside>
</template>

<style scoped>
.reference-sidebar {
  position: sticky;
  top: 0;
  display: flex;
  flex-direction: column;
  width: var(--sidebar-w);
  height: 100vh;
  flex-shrink: 0;
  background: var(--glass-strong);
  backdrop-filter: blur(14px) saturate(125%);
  border-right: 1px solid var(--glass-border);
  z-index: 20;
  transition: width var(--transition-normal);
}

.reference-sidebar.is-collapsed {
  width: 76px;
}

/* ---------- 品牌 ---------- */
.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 72px;
  padding: 0 20px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}

.is-collapsed .brand {
  justify-content: center;
  padding: 0;
}

.brand-mark {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  flex-shrink: 0;
  border-radius: 12px;
  background: linear-gradient(140deg, var(--sky-50), var(--sky-100));
}

.brand-mark svg {
  width: 28px;
  height: 28px;
}

.brand-name {
  font-size: 18px;
  font-weight: 700;
  letter-spacing: 0.2px;
  color: var(--ink);
  line-height: 1.2;
}

.brand-sub {
  font-size: 13px;
  color: var(--muted);
  letter-spacing: 1.2px;
}

/* ---------- 导航 ---------- */
.nav {
  flex: 1;
  overflow-y: auto;
  padding: 18px 0 12px;
}

.group + .group {
  margin-top: 24px;
}

.group-title {
  padding: 0 20px 8px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--muted);
  letter-spacing: 0.8px;
  text-transform: uppercase;
}

.nav-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  width: calc(100% - 24px);
  margin: 2px 12px;
  padding: 12px 14px;
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--ink-2);
  font-family: inherit;
  font-size: 15px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  transition: background var(--transition-fast), border-color var(--transition-fast);
}

.nav-item:hover {
  background: var(--sky-50);
  color: var(--ink);
}

.nav-item.is-active {
  background: var(--primary-soft);
  border-color: rgba(22, 143, 219, 0.22);
  color: var(--primary-strong);
  font-weight: 600;
}

.nav-item.is-collapsed {
  justify-content: center;
  width: 52px;
  height: 52px;
  margin: 4px auto;
  padding: 0;
  gap: 0;
}

.nav-icon-wrapper {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  flex-shrink: 0;
}

.nav-icon-svg {
  width: 18px;
  height: 18px;
  color: currentColor;
}

.nav-icon {
  color: currentColor;
}

.nav-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.nav-badge {
  flex-shrink: 0;
  min-width: 24px;
  height: 20px;
  padding: 0 6px;
  border-radius: 10px;
  background: var(--danger);
  color: white;
  font-size: 12px;
  font-weight: 700;
  line-height: 20px;
  text-align: center;
}

.is-collapsed .nav-badge {
  position: absolute;
  top: 6px;
  right: 6px;
  min-width: 18px;
  height: 18px;
  padding: 0 4px;
  font-size: 11px;
  line-height: 18px;
}

.nav-chevron {
  color: var(--primary);
  opacity: 0.8;
  margin-left: 4px;
}

/* ---------- 侧边栏宣传卡 ---------- */
.sidebar-promo {
  margin: 12px 16px 20px;
  border-radius: var(--radius);
  overflow: hidden;
  aspect-ratio: var(--sidebar-promo-ratio);
  flex-shrink: 0;
}

.promo-content {
  position: relative;
  width: 100%;
  height: 100%;
}

.promo-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
  border-radius: var(--radius);
}

.promo-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(to top, rgba(23, 61, 98, 0.45), transparent 40%);
  border-radius: var(--radius);
  display: flex;
  align-items: flex-end;
  padding: 16px;
}

.promo-text {
  color: white;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
}

.promo-title {
  font-size: 15px;
  font-weight: 600;
  margin-bottom: 2px;
}

.promo-subtitle {
  font-size: 13px;
  opacity: 0.9;
}

/* ---------- 收起按钮 ---------- */
.collapse-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 48px;
  margin: 0 16px 20px;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--glass);
  color: var(--muted);
  font-family: inherit;
  font-size: 13.5px;
  cursor: pointer;
  transition: all var(--transition-fast);
  flex-shrink: 0;
}

.collapse-btn:hover {
  color: var(--ink);
  border-color: var(--border-strong);
  background: var(--glass-strong);
}

.is-collapsed .collapse-btn {
  margin: 0 auto 20px;
  width: 52px;
}

.collapse-icon {
  transition: transform var(--transition-normal);
}

.is-collapsed .collapse-icon {
  transform: rotate(-90deg);
}

/* 窄屏：转为顶部导航 */
@media (max-width: 960px) {
  .reference-sidebar,
  .reference-sidebar.is-collapsed {
    position: static;
    width: 100%;
    height: auto;
    border-right: none;
    border-bottom: 1px solid var(--border);
  }

  .brand {
    height: 64px;
  }

  .nav {
    display: flex;
    gap: 8px;
    padding: 12px 16px;
    overflow-x: auto;
    overflow-y: hidden;
  }

  .group {
    display: flex;
    gap: 6px;
    flex-shrink: 0;
  }

  .group + .group {
    margin-top: 0;
  }

  .group-title,
  .sidebar-promo,
  .collapse-btn {
    display: none;
  }

  .nav-item,
  .nav-item.is-collapsed {
    width: auto;
    height: 42px;
    margin: 0;
    padding: 0 14px;
    gap: 8px;
    white-space: nowrap;
  }

  .is-collapsed .nav-badge {
    position: static;
    min-width: 22px;
    height: 20px;
    padding: 0 6px;
  }
}
</style>

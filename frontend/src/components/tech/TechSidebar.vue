<script setup lang="ts">
import { computed } from 'vue'
import AppIcon from '@/components/base/AppIcon.vue'
import SidebarArt from '@/components/tech/SidebarArt.vue'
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
</script>

<template>
  <aside class="sidebar" :class="{ 'is-collapsed': collapsed }">
    <div class="brand">
      <div class="brand-mark">
        <svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path
            d="M5 17c4.5-6 9-8 12.5-8 2.8 0 5.2 1.2 7 3.2-1.8 5-5.6 8.3-10.6 8.3-3.3 0-6.3-1.2-8.9-3.5Z"
            fill="currentColor"
            opacity=".18"
          />
          <path
            d="M6 17.2c4.2-5.4 8.4-7.4 11.6-7.4 2.6 0 4.8 1 6.5 2.8"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
          />
          <path
            d="M24.6 12.4 28 10.2v10.6l-3.4-2.2"
            fill="currentColor"
            opacity=".55"
          />
          <circle cx="13" cy="16.4" r="1.1" fill="currentColor" />
          <path
            d="M5 23.4c2.4-1.4 4.8-1.4 7.2 0s4.8 1.4 7.2 0 4.8-1.4 7.2 0"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            opacity=".5"
          />
        </svg>
      </div>
      <div v-if="!collapsed" class="brand-text">
        <div class="brand-name">AquaGuard</div>
        <div class="brand-sub">智慧鱼塘</div>
      </div>
    </div>

    <nav class="nav">
      <section v-for="group in groups" :key="group.title" class="group">
        <div v-if="!collapsed" class="group-title">{{ group.title }}</div>
        <button
          v-for="item in group.list"
          :key="item.path"
          type="button"
          class="nav-item"
          :class="{ 'is-active': isActive(item.path), 'is-collapsed': collapsed }"
          :title="collapsed ? item.label : undefined"
          @click="emit('item-click', item)"
        >
          <AppIcon class="nav-icon" :name="item.icon" :size="20" />
          <span v-if="!collapsed" class="nav-label">{{ item.label }}</span>
          <span v-if="item.badge && item.badge > 0" class="nav-badge">
            {{ badgeText(item.badge) }}
          </span>
        </button>
      </section>
    </nav>

    <SidebarArt v-if="!collapsed" class="sidebar-art" />

    <button type="button" class="collapse" @click="emit('toggle-collapse')">
      <AppIcon name="chevron" :size="16" class="collapse-icon" />
      <span v-if="!collapsed">收起</span>
    </button>
  </aside>
</template>

<style scoped>
.sidebar {
  position: sticky;
  top: 0;
  display: flex;
  flex-direction: column;
  width: var(--sidebar-w);
  height: 100vh;
  flex-shrink: 0;
  background: rgba(255, 255, 255, 0.78);
  backdrop-filter: blur(18px);
  border-right: 1px solid var(--border);
  transition: width var(--tech-transition-normal);
  z-index: 20;
}

.sidebar.is-collapsed {
  width: 76px;
}

/* ---------- 品牌 ---------- */
.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 68px;
  padding: 0 18px;
  border-bottom: 1px solid var(--surface-3);
  flex-shrink: 0;
}

.is-collapsed .brand {
  justify-content: center;
  padding: 0;
}

.brand-mark {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border-radius: 11px;
  background: linear-gradient(140deg, #e7f6fd, #d3edf9);
  color: var(--primary-strong);
}

.brand-mark svg {
  width: 26px;
  height: 26px;
}

.brand-name {
  font-size: 17px;
  font-weight: 700;
  letter-spacing: 0.2px;
  color: var(--ink);
  line-height: 1.2;
}

.brand-sub {
  font-size: 12px;
  color: var(--muted);
  letter-spacing: 1.5px;
}

/* ---------- 导航 ---------- */
.nav {
  flex: 1;
  overflow-y: auto;
  padding: 14px 0 8px;
}

.group + .group {
  margin-top: 18px;
}

.group-title {
  padding: 0 20px 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
  letter-spacing: 0.8px;
}

.nav-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 11px;
  width: calc(100% - 20px);
  margin: 2px 10px;
  padding: 10px 12px;
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  background: none;
  color: var(--ink-2);
  font-family: inherit;
  font-size: 15px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  transition: background var(--tech-transition-fast), color var(--tech-transition-fast);
}

.nav-item:hover {
  background: var(--surface-3);
  color: var(--ink);
}

.nav-item.is-active {
  background: var(--primary-soft);
  border-color: rgba(11, 145, 205, 0.22);
  color: var(--primary-strong);
  font-weight: 600;
}

.nav-item.is-collapsed {
  justify-content: center;
  width: 48px;
  height: 48px;
  margin: 4px auto;
  padding: 0;
  gap: 0;
}

.nav-icon {
  flex-shrink: 0;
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
  min-width: 22px;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--danger);
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  line-height: 16px;
  text-align: center;
}

.is-collapsed .nav-badge {
  position: absolute;
  top: 2px;
  right: -4px;
}

/* ---------- 插画与收起 ---------- */
.sidebar-art {
  margin: 0 12px 10px;
  flex-shrink: 0;
}

.collapse {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 44px;
  margin: 0 12px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--surface);
  color: var(--muted);
  font-family: inherit;
  font-size: 13px;
  cursor: pointer;
  transition: all var(--tech-transition-fast);
  flex-shrink: 0;
}

.collapse:hover {
  color: var(--ink);
  border-color: var(--border-strong);
}

.collapse-icon {
  transform: rotate(180deg);
  transition: transform var(--tech-transition-normal);
}

.is-collapsed .collapse {
  margin: 0 auto 12px;
  width: 48px;
}

.is-collapsed .collapse-icon {
  transform: none;
}

/* 窄屏：转为顶部横向导航 */
@media (max-width: 960px) {
  .sidebar,
  .sidebar.is-collapsed {
    position: static;
    width: 100%;
    height: auto;
    border-right: none;
    border-bottom: 1px solid var(--border);
  }

  .brand {
    height: 60px;
  }

  .nav {
    display: flex;
    gap: 8px;
    padding: 8px 12px;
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
  .sidebar-art,
  .collapse {
    display: none;
  }

  .nav-item,
  .nav-item.is-collapsed {
    width: auto;
    height: 40px;
    margin: 0;
    padding: 0 12px;
    gap: 8px;
    white-space: nowrap;
  }
}
</style>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { MenuItem } from '@/types/menu'

interface Props {
  items: MenuItem[]
  activePath?: string
  collapsed?: boolean
  showLogo?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  activePath: '',
  collapsed: false,
  showLogo: true
})

const emit = defineEmits<{
  'item-click': [item: MenuItem]
  'toggle-collapse': []
}>()

const hoveredItem = ref<string>('')

const menuGroups = computed(() => {
  const groups: Record<string, MenuItem[]> = {}

  props.items.forEach(item => {
    const group = item.group || 'default'
    if (!groups[group]) {
      groups[group] = []
    }
    groups[group].push(item)
  })

  return groups
})

const isActive = (path: string) => {
  return props.activePath === path || props.activePath.startsWith(`${path}/`)
}

const handleItemClick = (item: MenuItem) => {
  if (!item.disabled) {
    emit('item-click', item)
  }
}
</script>

<template>
  <aside class="tech-sidebar" :class="{ collapsed }">
    <!-- 背景发光效果 -->
    <div class="sidebar-background"></div>
    <div class="sidebar-glow"></div>

    <!-- Logo区 -->
    <div class="sidebar-logo" v-if="showLogo">
      <div class="logo-icon">
        <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
          <path d="M16 4C20.4183 4 24 7.58172 24 12C24 16.4183 20.4183 20 16 20C11.5817 20 8 16.4183 8 12C8 7.58172 11.5817 4 16 4Z" fill="url(#fish-gradient)" />
          <path d="M10 18C10 22.4183 13.5817 26 18 26H20C24.4183 26 28 22.4183 28 18C28 13.5817 24.4183 10 20 10H18C13.5817 10 10 13.5817 10 18Z" fill="url(#fish-gradient)" opacity="0.8" />
          <defs>
            <linearGradient id="fish-gradient" x1="4" y1="16" x2="28" y2="16" gradientUnits="userSpaceOnUse">
              <stop stop-color="#0e9488" />
              <stop offset="1" stop-color="#25b9a7" />
            </linearGradient>
          </defs>
        </svg>
      </div>
      <div class="logo-text" v-if="!collapsed">
        <div class="logo-title">AquaGuard</div>
        <div class="logo-subtitle">智慧鱼塘</div>
      </div>
    </div>

    <!-- 菜单分组 -->
    <nav class="sidebar-nav">
      <div v-for="(groupItems, groupName) in menuGroups" :key="groupName" class="menu-group">
        <div class="group-label" v-if="!collapsed && groupName !== 'default'">
          {{ groupName }}
        </div>

        <ul class="menu-list">
          <li
            v-for="item in groupItems"
            :key="item.path"
            class="menu-item"
            :class="{
              active: isActive(item.path),
              disabled: item.disabled,
              collapsed: collapsed
            }"
            @mouseenter="hoveredItem = item.path"
            @mouseleave="hoveredItem = ''"
            @click="handleItemClick(item)"
          >
            <!-- 激活指示器 -->
            <div class="item-indicator" v-if="isActive(item.path)"></div>

            <!-- 图标 -->
            <div class="item-icon">
              <span class="icon-text">{{ item.icon }}</span>
            </div>

            <!-- 文字（折叠时隐藏） -->
            <div class="item-content" v-if="!collapsed">
              <span class="item-label">{{ item.label }}</span>
              <span class="item-badge" v-if="item.badge">
                {{ item.badge }}
              </span>
            </div>

            <!-- 子菜单指示器 -->
            <div class="item-arrow" v-if="item.children && !collapsed">
              <span>›</span>
            </div>

            <!-- 悬停效果 -->
            <div class="item-hover-effect" :class="{ active: hoveredItem === item.path }"></div>
          </li>
        </ul>
      </div>
    </nav>

    <!-- 折叠按钮 -->
    <div class="sidebar-footer">
      <button class="collapse-btn" @click="$emit('toggle-collapse')">
        <span class="btn-icon">{{ collapsed ? '›' : '‹' }}</span>
        <span class="btn-text" v-if="!collapsed">收起</span>
      </button>
    </div>
  </aside>
</template>

<style scoped>
.tech-sidebar {
  position: relative;
  width: 280px;
  height: 100vh;
  background: var(--tech-bg-surface);
  border-right: var(--tech-border-primary);
  display: flex;
  flex-direction: column;
  transition: all var(--tech-transition-normal);
  overflow: hidden;
}

.tech-sidebar.collapsed {
  width: 72px;
}

.sidebar-background {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: linear-gradient(180deg,
    rgba(14, 148, 136, 0.05) 0%,
    transparent 30%,
    transparent 100%);
  pointer-events: none;
}

.sidebar-glow {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(90deg,
    transparent,
    rgba(100, 255, 218, 0.3),
    transparent);
  pointer-events: none;
}

.sidebar-logo {
  padding: var(--tech-space-xl) var(--tech-space-lg);
  display: flex;
  align-items: center;
  gap: var(--tech-space-md);
  border-bottom: var(--tech-border-primary);
  min-height: 88px;
}

.logo-icon {
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(14, 148, 136, 0.1);
  border-radius: var(--tech-radius-md);
  border: 1px solid rgba(14, 148, 136, 0.2);
}

.logo-text {
  flex: 1;
}

.logo-title {
  font-size: 20px;
  font-weight: 700;
  color: var(--tech-text-primary);
  margin-bottom: var(--tech-space-xs);
  background: linear-gradient(90deg, #0e9488, #25b9a7);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.logo-subtitle {
  font-size: 12px;
  color: var(--tech-text-tertiary);
  letter-spacing: 1px;
}

.sidebar-nav {
  flex: 1;
  padding: var(--tech-space-lg) 0;
  overflow-y: auto;
}

.menu-group {
  margin-bottom: var(--tech-space-xl);
}

.group-label {
  padding: 0 var(--tech-space-lg) var(--tech-space-sm);
  font-size: 11px;
  font-weight: 600;
  color: var(--tech-text-muted);
  text-transform: uppercase;
  letter-spacing: 1px;
}

.menu-list {
  list-style: none;
  padding: 0;
  margin: 0;
}

.menu-item {
  position: relative;
  margin: 2px var(--tech-space-lg);
  padding: var(--tech-space-md) var(--tech-space-lg);
  border-radius: var(--tech-radius-md);
  display: flex;
  align-items: center;
  gap: var(--tech-space-md);
  cursor: pointer;
  transition: all var(--tech-transition-fast);
  user-select: none;
}

.menu-item.collapsed {
  padding: var(--tech-space-md);
  justify-content: center;
}

.menu-item:not(.disabled):hover {
  background: rgba(255, 255, 255, 0.05);
}

.menu-item.active {
  background: rgba(14, 148, 136, 0.1);
  border: 1px solid rgba(14, 148, 136, 0.3);
}

.menu-item.active .item-label {
  color: var(--tech-primary-light);
  font-weight: 500;
}

.menu-item.disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.item-indicator {
  position: absolute;
  left: 0;
  top: 50%;
  transform: translateY(-50%);
  width: 3px;
  height: 20px;
  background: var(--tech-primary);
  border-radius: 0 2px 2px 0;
  opacity: 0;
  transition: opacity var(--tech-transition-fast);
}

.menu-item.active .item-indicator {
  opacity: 1;
}

.item-icon {
  width: 20px;
  height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
  color: var(--tech-text-secondary);
  flex-shrink: 0;
}

.menu-item.active .item-icon {
  color: var(--tech-primary-light);
}

.item-content {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-width: 0;
}

.item-label {
  font-size: 14px;
  color: var(--tech-text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.item-badge {
  padding: 2px 6px;
  background: var(--tech-error);
  color: white;
  font-size: 11px;
  font-weight: 600;
  border-radius: 10px;
  min-width: 20px;
  text-align: center;
}

.item-arrow {
  color: var(--tech-text-tertiary);
  font-size: 16px;
  transform: rotate(0);
  transition: transform var(--tech-transition-fast);
}

.menu-item:hover .item-arrow {
  transform: rotate(90deg);
}

.item-hover-effect {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  border-radius: var(--tech-radius-md);
  background: radial-gradient(circle at var(--mouse-x, 50%) var(--mouse-y, 50%),
    rgba(100, 255, 218, 0.1) 0%,
    transparent 60%);
  opacity: 0;
  transition: opacity var(--tech-transition-fast);
  pointer-events: none;
}

.item-hover-effect.active {
  opacity: 1;
}

.sidebar-footer {
  padding: var(--tech-space-lg);
  border-top: var(--tech-border-primary);
}

.collapse-btn {
  width: 100%;
  padding: var(--tech-space-md);
  background: rgba(255, 255, 255, 0.05);
  border: var(--tech-border-primary);
  border-radius: var(--tech-radius-md);
  color: var(--tech-text-secondary);
  font-size: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--tech-space-sm);
  cursor: pointer;
  transition: all var(--tech-transition-fast);
}

.collapse-btn:hover {
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(255, 255, 255, 0.2);
}

.btn-icon {
  font-size: 16px;
  font-weight: bold;
}

.btn-text {
  font-size: 12px;
}

.tech-sidebar.collapsed .collapse-btn .btn-icon {
  transform: rotate(180deg);
}

/* 滚动条样式 */
.sidebar-nav::-webkit-scrollbar {
  width: 4px;
}

.sidebar-nav::-webkit-scrollbar-track {
  background: transparent;
}

.sidebar-nav::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.1);
  border-radius: 2px;
}

.sidebar-nav::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.2);
}

/* 响应式 */
@media (max-width: 768px) {
  .tech-sidebar:not(.collapsed) {
    width: 240px;
  }
}

@media (max-width: 480px) {
  .tech-sidebar {
    width: 100% !important;
    height: auto;
    border-right: none;
    border-bottom: var(--tech-border-primary);
  }

  .sidebar-logo {
    padding: var(--tech-space-lg);
    min-height: 72px;
  }

  .sidebar-nav {
    display: flex;
    overflow-x: auto;
    padding: var(--tech-space-md) 0;
  }

  .menu-group {
    margin-bottom: 0;
    margin-right: var(--tech-space-lg);
    flex-shrink: 0;
  }

  .group-label {
    display: none;
  }

  .menu-list {
    display: flex;
    gap: var(--tech-space-md);
  }

  .menu-item {
    flex-direction: column;
    padding: var(--tech-space-md);
    margin: 0;
    width: 64px;
  }

  .item-content {
    flex-direction: column;
    gap: var(--tech-space-xs);
  }

  .item-badge {
    position: absolute;
    top: 4px;
    right: 4px;
  }

  .sidebar-footer {
    display: none;
  }
}
</style>
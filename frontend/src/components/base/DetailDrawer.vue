<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue'
import AppIcon from './AppIcon.vue'

const props = withDefaults(
  defineProps<{
    open: boolean
    title: string
    subtitle?: string
    width?: string
  }>(),
  { subtitle: '', width: '540px' },
)

const emit = defineEmits<{ close: [] }>()

let previousOverflow = ''

watch(
  () => props.open,
  (open) => {
    if (open) {
      previousOverflow = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      return
    }
    document.body.style.overflow = previousOverflow
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  document.body.style.overflow = previousOverflow
})
</script>

<template>
  <Teleport to="body">
    <Transition name="detail-drawer">
      <div v-if="open" class="detail-mask" @click.self="emit('close')">
        <aside class="detail-panel" :style="{ width }" role="dialog" aria-modal="true" :aria-label="title">
          <header class="detail-head">
            <div class="grow">
              <div class="detail-title">{{ title }}</div>
              <div v-if="subtitle" class="detail-sub">{{ subtitle }}</div>
            </div>
            <button class="btn btn-ghost btn-sm" title="关闭" @click="emit('close')">
              <AppIcon name="close" :size="16" />
            </button>
          </header>
          <div class="detail-body"><slot /></div>
          <footer v-if="$slots.footer" class="detail-foot"><slot name="footer" /></footer>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.detail-mask {
  position: fixed;
  inset: 0;
  z-index: 260;
  display: flex;
  justify-content: flex-end;
  background: rgba(9, 32, 44, 0.38);
  backdrop-filter: blur(2px);
}

.detail-panel {
  max-width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--surface);
  border-left: 1px solid var(--border);
  box-shadow: -20px 0 60px rgba(12, 43, 52, 0.18);
}

.detail-head {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 20px 22px 16px;
  border-bottom: 1px solid var(--border);
}

.detail-title {
  font-size: 17px;
  font-weight: 650;
  color: var(--ink);
  line-height: 1.35;
}

.detail-sub {
  margin-top: 4px;
  font-size: 12px;
  color: var(--ink-2);
}

.detail-body {
  flex: 1;
  overflow-y: auto;
  padding: 20px 22px;
}

.detail-foot {
  padding: 12px 22px;
  border-top: 1px solid var(--border);
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.detail-drawer-enter-active,
.detail-drawer-leave-active {
  transition: opacity 0.2s ease;
}

.detail-drawer-enter-active .detail-panel,
.detail-drawer-leave-active .detail-panel {
  transition: transform 0.24s ease;
}

.detail-drawer-enter-from,
.detail-drawer-leave-to {
  opacity: 0;
}

.detail-drawer-enter-from .detail-panel,
.detail-drawer-leave-to .detail-panel {
  transform: translateX(24px);
}
</style>

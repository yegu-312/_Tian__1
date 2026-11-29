<script setup lang="ts">
import { useUiStore } from '@/stores/ui'
import AppIcon from './AppIcon.vue'

const ui = useUiStore()
</script>

<template>
  <div class="toast-host">
    <div v-for="item in ui.toasts" :key="item.id" class="toast" :data-tone="item.tone">
      <AppIcon
        :name="item.tone === 'success' ? 'check' : item.tone === 'default' ? 'bell' : 'close'"
        :size="14"
      />
      <span class="grow">{{ item.message }}</span>
    </div>
  </div>
</template>

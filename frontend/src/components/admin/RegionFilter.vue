<script setup lang="ts">
import { computed } from 'vue'
import { cityOptions, countiesOf } from '@/utils/regionCatalog'

const props = defineProps<{
  city: string
  county: string
}>()

const emit = defineEmits<{
  'update:city': [value: string]
  'update:county': [value: string]
  change: []
}>()

const counties = computed(() => countiesOf(props.city))

function onCity(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  emit('update:city', value)
  emit('update:county', '')
  emit('change')
}

function onCounty(event: Event) {
  emit('update:county', (event.target as HTMLSelectElement).value)
  emit('change')
}
</script>

<template>
  <div class="region-filter">
    <select class="select" :value="city" aria-label="按城市筛选" @change="onCity">
      <option value="">全部城市</option>
      <option v-for="item in cityOptions" :key="item.value" :value="item.value">
        {{ item.label }}
      </option>
    </select>
    <select
      class="select"
      :value="county"
      :disabled="!city"
      aria-label="按县区筛选"
      @change="onCounty"
    >
      <option value="">{{ city ? '全部县区' : '先选城市' }}</option>
      <option v-for="item in counties" :key="item.value" :value="item.value">
        {{ item.label }}
      </option>
    </select>
  </div>
</template>

<style scoped>
.region-filter {
  display: flex;
  gap: 8px;
  align-items: center;
}

.region-filter .select {
  width: 132px;
}

@media (max-width: 720px) {
  .region-filter {
    width: 100%;
  }

  .region-filter .select {
    flex: 1;
    width: auto;
    min-width: 0;
  }
}
</style>

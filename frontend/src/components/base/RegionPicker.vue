<script setup lang="ts">
/* ==== AquaGuard · 省市区三级联动 ====
 * 数据来自 public/pca-code.json（全国省/市/区），首次加载后缓存在内存里。
 * 对外只暴露一个字符串：江西省南昌市南昌县。
 */
import { computed, onMounted, ref, watch } from 'vue'

interface RegionNode {
  code: string
  name: string
  children?: RegionNode[]
}

const props = withDefaults(
  defineProps<{ modelValue: string; disabled?: boolean; defaultProvince?: string }>(),
  { disabled: false, defaultProvince: '' },
)
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

let cache: RegionNode[] | null = null

const provinces = ref<RegionNode[]>([])
const province = ref('')
const city = ref('')
const district = ref('')
const loading = ref(true)

const cities = computed(() => provinces.value.find((p) => p.name === province.value)?.children ?? [])
const districts = computed(() => cities.value.find((c) => c.name === city.value)?.children ?? [])

/** 直辖市 / 特殊城市下的"市辖区"不展示，区县直接挂在省级下 */
const showCity = computed(() => cities.value.length > 1 || cities.value[0]?.name !== '市辖区')

function emitValue() {
  const complete = Boolean(province.value && (!showCity.value || city.value) && district.value)
  const parts = [province.value, showCity.value ? city.value : '', district.value].filter(Boolean)
  emit('update:modelValue', complete ? parts.join('') : '')
}

function onProvince() {
  city.value = ''
  district.value = ''
  emitValue()
}

function onCity() {
  district.value = ''
  emitValue()
}

function onDistrict() {
  emitValue()
}

/** 把外部传入的 "江西省南昌市南昌县" 还原成三级选中态 */
function applyFromString(raw: string) {
  if (!raw || !provinces.value.length) return
  const p = provinces.value.find((item) => raw.startsWith(item.name))
  if (!p) return
  province.value = p.name
  const rest = raw.slice(p.name.length)
  const c = (p.children ?? []).find((item) => rest.startsWith(item.name))
  if (!c) {
    city.value = ''
    district.value = ''
    return
  }
  city.value = c.name
  const tail = rest.slice(c.name.length)
  district.value = (c.children ?? []).find((item) => tail.startsWith(item.name))?.name ?? ''
}

async function load() {
  try {
    if (!cache) {
      const res = await fetch('/pca-code.json')
      cache = (await res.json()) as RegionNode[]
    }
    provinces.value = cache
  } catch {
    provinces.value = []
  } finally {
    loading.value = false
    if (props.modelValue) {
      applyFromString(props.modelValue)
    } else if (props.defaultProvince) {
      const p = provinces.value.find((item) => item.name === props.defaultProvince)
      if (p) {
        province.value = p.name
        city.value = ''
        district.value = ''
        emitValue()
      }
    }
  }
}

onMounted(load)

watch(
  () => props.modelValue,
  (value) => {
    // 外部清空时同步清空选择
    if (!value) {
      province.value = ''
      city.value = ''
      district.value = ''
      return
    }
    if (!province.value) applyFromString(value)
  },
)
</script>

<template>
  <div class="region-picker">
    <select
      v-model="province"
      class="input"
      :disabled="disabled || loading"
      @change="onProvince"
    >
      <option value="">{{ loading ? '加载中…' : '请选择省份' }}</option>
      <option v-for="item in provinces" :key="item.code" :value="item.name">{{ item.name }}</option>
    </select>

    <select
      v-if="showCity"
      v-model="city"
      class="input"
      :disabled="disabled || !province"
      @change="onCity"
    >
      <option value="">{{ province ? '请选择城市' : '先选省份' }}</option>
      <option v-for="item in cities" :key="item.code" :value="item.name">{{ item.name }}</option>
    </select>

    <select
      v-model="district"
      class="input"
      :disabled="disabled || !city"
      @change="onDistrict"
    >
      <option value="">{{ city ? '请选择区县' : '先选城市' }}</option>
      <option v-for="item in districts" :key="item.code" :value="item.name">{{ item.name }}</option>
    </select>
  </div>
</template>

<style scoped>
.region-picker {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

@media (max-width: 720px) {
  .region-picker {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>

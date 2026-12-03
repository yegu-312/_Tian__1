<script setup lang="ts">
/**
 * 素材图标：以 CSS mask 方式渲染 public/assets/icons 下的 SVG，
 * 颜色跟随 color，尺寸跟随 size，避免 <img> 无法换色的问题。
 */
interface Props {
  name: string
  size?: number
}

const props = withDefaults(defineProps<Props>(), {
  size: 18,
})
</script>

<template>
  <span
    class="asset-icon"
    :style="{
      width: `${size}px`,
      height: `${size}px`,
      maskImage: `url(/assets/icons/${name}.svg)`,
      WebkitMaskImage: `url(/assets/icons/${name}.svg)`,
    }"
    aria-hidden="true"
  />
</template>

<style scoped>
.asset-icon {
  display: inline-block;
  flex-shrink: 0;
  background-color: currentColor;
  mask-position: center;
  mask-size: contain;
  mask-repeat: no-repeat;
  -webkit-mask-position: center;
  -webkit-mask-size: contain;
  -webkit-mask-repeat: no-repeat;
}
</style>

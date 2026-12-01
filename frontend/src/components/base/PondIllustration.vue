<script setup lang="ts">
/* ==== AquaGuard · 鱼塘插画 ====
 * 手绘线性风格的小场景，用于空状态和页面底部留白，
 * 纯内联 SVG：不额外请求图片，颜色跟随主题变量。
 */
withDefaults(defineProps<{ width?: number; tone?: 'brand' | 'muted' }>(), {
  width: 260,
  tone: 'brand',
})
</script>

<template>
  <svg
    class="pond-illus"
    :class="tone === 'muted' ? 'is-muted' : ''"
    :width="width"
    viewBox="0 0 260 170"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <!-- 背后的大椭圆：塘埂 -->
    <ellipse
      class="line-soft"
      cx="130"
      cy="104"
      rx="104"
      ry="46"
      stroke="currentColor"
      stroke-width="1.4"
      stroke-dasharray="5 7"
    />

    <!-- 水面 -->
    <path
      class="surface"
      d="M40 100c0-24 40-40 90-40s90 16 90 40-40 38-90 38-90-14-90-38Z"
      fill="currentColor"
      fill-opacity="0.07"
    />
    <path
      class="line"
      d="M40 100c0-24 40-40 90-40s90 16 90 40-40 38-90 38-90-14-90-38Z"
      stroke="currentColor"
      stroke-width="1.6"
    />

    <!-- 水波 -->
    <path
      class="line-soft"
      d="M74 96c8-5 16-5 24 0s16 5 24 0"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
    />
    <path
      class="line-soft"
      d="M118 112c7-4 14-4 21 0s14 4 21 0"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
    />

    <!-- 小鱼 -->
    <path
      class="accent"
      d="M108 100c6-5 15-6 21-2 3 2 3 5 0 7-6 4-15 3-21-2Z"
      fill="currentColor"
      fill-opacity="0.55"
    />
    <path
      class="accent"
      d="M108 100c-4-4-8-5-11-4 1 3 2 5 4 6-2 1-3 3-4 6 3 1 7 0 11-4Z"
      fill="currentColor"
      fill-opacity="0.3"
    />
    <circle cx="125" cy="99" r="1.1" fill="var(--surface, #fff)" />

    <!-- 水草 -->
    <path
      class="line-soft"
      d="M62 128c-2-10 1-18 5-24M70 130c-1-9 2-15 6-19M79 129c-1-7 1-12 4-15"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
    />

    <!-- 右侧芦苇 -->
    <path
      class="line-soft"
      d="M196 124c4-12 5-22 4-30M203 126c3-10 3-18 2-25"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
    />
    <ellipse class="accent" cx="200" cy="90" rx="3.2" ry="6" fill="currentColor" fill-opacity="0.4" />
    <ellipse class="accent" cx="205" cy="98" rx="2.6" ry="5" fill="currentColor" fill-opacity="0.25" />

    <!-- 上方气泡 -->
    <circle class="line-soft" cx="150" cy="58" r="4" stroke="currentColor" stroke-width="1.3" />
    <circle class="line-soft" cx="162" cy="44" r="2.6" stroke="currentColor" stroke-width="1.3" />

    <!-- 底部地面线 -->
    <path
      class="line-soft"
      d="M28 146h204"
      stroke="currentColor"
      stroke-width="1.2"
      stroke-linecap="round"
      stroke-dasharray="2 8"
    />
  </svg>
</template>

<style scoped>
.pond-illus {
  display: block;
  color: var(--primary);
  opacity: 0.9;
}

.pond-illus.is-muted {
  color: var(--muted);
  opacity: 0.8;
}

.line {
  stroke: currentColor;
  opacity: 0.55;
}

.line-soft {
  stroke: currentColor;
  opacity: 0.32;
}

.surface {
  color: var(--primary);
}
</style>

<script setup lang="ts">
/**
 * 侧边栏底部装饰插画
 * 纯 SVG 绘制，无外部图片依赖；配色取自 tokens 的天蓝与青绿。
 */
</script>

<template>
  <div class="art" aria-hidden="true">
    <svg viewBox="0 0 208 132" fill="none">
      <defs>
        <radialGradient id="art-glow" cx="50%" cy="46%" r="55%">
          <stop offset="0%" stop-color="#bfeaf9" stop-opacity=".85" />
          <stop offset="100%" stop-color="#bfeaf9" stop-opacity="0" />
        </radialGradient>
        <linearGradient id="art-fish" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#35a8dd" />
          <stop offset="100%" stop-color="#17b083" />
        </linearGradient>
        <linearGradient id="art-wave" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#8fd8f0" stop-opacity=".55" />
          <stop offset="100%" stop-color="#8fd8f0" stop-opacity="0" />
        </linearGradient>
      </defs>

      <circle cx="104" cy="60" r="60" fill="url(#art-glow)" />

      <!-- 光点 -->
      <circle cx="46" cy="30" r="2.2" fill="#7fd0ee" opacity=".8" />
      <circle cx="168" cy="44" r="1.8" fill="#5fc8e6" opacity=".7" />
      <circle cx="150" cy="22" r="1.4" fill="#8ce8d0" opacity=".8" />
      <circle cx="62" cy="52" r="1.4" fill="#a5e3f5" opacity=".7" />

      <!-- 主鱼 -->
      <g transform="translate(74 40)">
        <path
          d="M38 12c6.6 0 12 4 15.5 10-3.5 6-8.9 10-15.5 10-8.4 0-15.2-4.5-15.2-10S29.6 12 38 12Z"
          fill="url(#art-fish)"
          opacity=".9"
        />
        <path d="M23 22 12 14v16l11-8Z" fill="#17b083" opacity=".75" />
        <circle cx="44" cy="20" r="1.9" fill="#fff" />
        <path
          d="M31 15c3 3.4 3 8.6 0 12"
          stroke="#fff"
          stroke-width="1.6"
          stroke-linecap="round"
          opacity=".55"
        />
      </g>

      <!-- 小鱼 -->
      <g transform="translate(118 62) scale(.62)">
        <path
          d="M38 12c6.6 0 12 4 15.5 10-3.5 6-8.9 10-15.5 10-8.4 0-15.2-4.5-15.2-10S29.6 12 38 12Z"
          fill="#48c6e8"
          opacity=".7"
        />
        <path d="M23 22 12 14v16l11-8Z" fill="#48c6e8" opacity=".55" />
        <circle cx="44" cy="20" r="2.4" fill="#fff" />
      </g>

      <!-- 水波 -->
      <path d="M4 96c16-9 32-9 48 0s32 9 48 0 32-9 48 0 32 9 48 0v36H4Z" fill="url(#art-wave)" />
      <path
        d="M6 104c16-8 32-8 48 0s32 8 48 0 32-8 48 0 32 8 48 0"
        stroke="#7fd0ee"
        stroke-width="1.4"
        stroke-linecap="round"
        opacity=".55"
      />
      <path
        d="M18 114c14-6 28-6 42 0s28 6 42 0 28-6 42 0 28 6 42 0"
        stroke="#9fdcf0"
        stroke-width="1.2"
        stroke-linecap="round"
        opacity=".45"
      />
    </svg>
    <p class="caption">让每一口塘<br />都有数据守护</p>
  </div>
</template>

<style scoped>
.art {
  position: relative;
  border-radius: var(--radius-md);
  background: linear-gradient(165deg, #f2fbff 0%, #e7f5fc 100%);
  border: 1px solid var(--border);
  overflow: hidden;
  padding-bottom: 8px;
}

.art svg {
  display: block;
  width: 100%;
  height: auto;
}

.caption {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 10px;
  margin: 0;
  text-align: center;
  font-size: 11px;
  line-height: 1.55;
  letter-spacing: 0.5px;
  color: var(--ink-2);
  opacity: 0.72;
}
</style>

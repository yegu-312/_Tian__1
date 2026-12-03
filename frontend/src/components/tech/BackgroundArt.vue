<script setup lang="ts">
/**
 * 页面背景装饰：远山、光晕与等高线
 * 固定铺底，低透明度，不使用位图，避免额外资源与失真。
 */
</script>

<template>
  <div class="backdrop" aria-hidden="true">
    <svg class="scene" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice">
      <defs>
        <radialGradient id="sun-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#ffe6a8" stop-opacity=".55" />
          <stop offset="55%" stop-color="#ffd9a0" stop-opacity=".18" />
          <stop offset="100%" stop-color="#ffd9a0" stop-opacity="0" />
        </radialGradient>
        <linearGradient id="ridge-far" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#b8dff0" stop-opacity=".45" />
          <stop offset="100%" stop-color="#b8dff0" stop-opacity="0" />
        </linearGradient>
        <linearGradient id="ridge-near" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#8fcee8" stop-opacity=".5" />
          <stop offset="100%" stop-color="#8fcee8" stop-opacity="0" />
        </linearGradient>
      </defs>

      <circle cx="1150" cy="180" r="260" fill="url(#sun-glow)" />
      <circle cx="230" cy="120" r="190" fill="url(#sun-glow)" opacity=".5" />

      <path
        d="M0 520c120-70 210-40 300-96s180-96 280-58 150 84 250 62 180-96 280-70 190 74 330 40v502H0Z"
        fill="url(#ridge-far)"
      />
      <path
        d="M0 640c140-58 230-26 330-84s170-72 270-42 170 70 270 52 170-74 270-52 170 66 300 38v348H0Z"
        fill="url(#ridge-near)"
      />

      <g stroke="#8fd0e8" fill="none" opacity=".28" stroke-width="1">
        <path d="M0 720c180-46 300 12 470-20s280-64 450-26 320 54 520 10" />
        <path d="M0 766c180-46 300 12 470-20s280-64 450-26 320 54 520 10" />
        <path d="M0 812c180-46 300 12 470-20s280-64 450-26 320 54 520 10" />
      </g>
    </svg>
  </div>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
  background:
    radial-gradient(900px 520px at 78% -8%, rgba(255, 231, 176, 0.34) 0%, transparent 68%),
    radial-gradient(760px 460px at 8% 4%, rgba(150, 214, 240, 0.28) 0%, transparent 70%),
    linear-gradient(180deg, #f5fcfe 0%, #eaf5fb 52%, #e4f1f8 100%);
}

.scene {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
</style>

<script setup lang="ts">
import AssetIcon from '@/components/reference/AssetIcon.vue'

interface Props {
  pondName?: string
}

withDefaults(defineProps<Props>(), {
  pondName: '',
})

const emit = defineEmits<{ open: [] }>()
</script>

<template>
  <div class="video-card glass-card">
    <header class="head">
      <div class="title">
        <AssetIcon name="video" :size="20" class="title-icon" />
        <h3>鱼塘实时视频</h3>
      </div>
      <span class="online"><i />在线</span>
    </header>

    <button type="button" class="frame" @click="emit('open')">
      <img src="/assets/pond-fullscreen.webp" alt="鱼塘实时画面" />
      <span class="play" aria-hidden="true"><i /></span>
      <span class="caption">
        <span>{{ pondName || '当前鱼塘' }} · 实时画面</span>
        <AssetIcon name="fullscreen" :size="17" />
      </span>
    </button>
  </div>
</template>

<style scoped>
.video-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  padding: 14px 16px;
}

.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.title {
  display: flex;
  align-items: center;
  gap: 10px;
}

.title-icon {
  color: var(--primary);
}

.title h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--ink);
}

.online {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--success);
  font-size: 13px;
  font-weight: 600;
}

.online i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
  box-shadow: 0 0 0 3px var(--success-soft);
}

.frame {
  position: relative;
  width: 100%;
  min-height: 150px;
  flex: 1;
  padding: 0;
  overflow: hidden;
  border: none;
  border-radius: var(--radius-md);
  background: var(--sky-100);
  cursor: pointer;
}

.frame img {
  display: block;
  width: 100%;
  height: 100%;
  min-height: 150px;
  object-fit: cover;
  transition: transform var(--transition-normal);
}

.frame:hover img {
  transform: scale(1.025);
}

.play {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 40px;
  height: 40px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: rgba(10, 44, 68, 0.5);
  border: 1px solid rgba(255, 255, 255, 0.6);
  transform: translate(-50%, -50%);
  backdrop-filter: blur(4px);
}

.play i {
  width: 0;
  height: 0;
  margin-left: 3px;
  border-top: 8px solid transparent;
  border-bottom: 8px solid transparent;
  border-left: 12px solid #fff;
}

.caption {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 24px 12px 9px;
  background: linear-gradient(transparent, rgba(8, 35, 55, 0.62));
  color: #fff;
  font-size: 12.5px;
}
</style>

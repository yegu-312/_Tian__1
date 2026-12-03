<script setup lang="ts">
interface Props {
  pondId?: number
  pondName?: string
}

const props = defineProps<Props>()

const isOnline = true // 假设在线

function playVideo() {
  console.log(`播放鱼塘视频: ${props.pondName}`)
}

function openFullscreen() {
  console.log('全屏播放视频')
}
</script>

<template>
  <div class="video-card glass-card">
    <div class="video-header">
      <div class="video-title">
        <img src="/assets/icons/camera.svg" alt="视频" class="title-icon" width="20" height="20" />
        <h3>鱼塘实时视频</h3>
      </div>

      <div class="video-status">
        <span class="status-dot" :class="{ online: isOnline }" />
        <span class="status-text">{{ isOnline ? '在线' : '离线' }}</span>
      </div>
    </div>

    <div class="video-container">
      <div class="video-placeholder" @click="playVideo">
        <div class="video-thumbnail">
          <!-- 模拟视频缩略图 -->
          <div class="thumbnail-scene">
            <div class="pond-water" />
            <div class="fountain-animation" />
            <div class="tree-group" />
            <div class="tree-group right" />
          </div>

          <!-- 播放按钮 -->
          <div class="play-button">
            <svg viewBox="0 0 80 80" width="60" height="60">
              <circle cx="40" cy="40" r="38" fill="rgba(255, 255, 255, 0.85)" stroke="rgba(255, 255, 255, 0.6)" stroke-width="2" />
              <path d="M32 25 L55 40 L32 55 Z" fill="var(--primary)" />
            </svg>
          </div>
        </div>

        <div class="video-info">
          <div class="video-label">{{ pondName || '一号塘' }}·实时画面</div>
          <button class="fullscreen-btn" title="全屏" @click.stop="openFullscreen">
            <img src="/assets/icons/fullscreen.svg" alt="全屏" width="14" height="14" />
          </button>
        </div>
      </div>
    </div>

    <div class="video-controls">
      <button class="control-btn">
        <img src="/assets/icons/record.svg" alt="录制" width="14" height="14" />
        录制
      </button>
      <button class="control-btn">
        <img src="/assets/icons/download.svg" alt="下载" width="14" height="14" />
        下载截图
      </button>
      <button class="control-btn">
        <img src="/assets/icons/settings.svg" alt="设置" width="14" height="14" />
        摄像头设置
      </button>
    </div>
  </div>
</template>

<style scoped>
.video-card {
  display: flex;
  flex-direction: column;
  height: 100%;
  border-radius: var(--radius);
  padding: 24px;
  backdrop-filter: blur(14px) saturate(125%);
}

.video-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
}

.video-title {
  display: flex;
  align-items: center;
  gap: 10px;
}

.title-icon {
  color: var(--primary);
}

.video-title h3 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--ink);
}

.video-status {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  border-radius: 999px;
  background: var(--success-soft);
}

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--muted);
}

.status-dot.online {
  background: var(--success);
  box-shadow: 0 0 0 4px rgba(23, 167, 122, 0.15);
  animation: pulse 2s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}

.status-text {
  font-size: 14px;
  font-weight: 600;
  color: var(--success);
}

.video-container {
  flex: 1;
  min-height: 0;
  margin-bottom: 16px;
}

.video-placeholder {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 200px;
  border-radius: var(--radius);
  background: linear-gradient(135deg, #1a5a8f, #2979a9);
  cursor: pointer;
  overflow: hidden;
}

.video-thumbnail {
  position: relative;
  width: 100%;
  height: 100%;
}

.thumbnail-scene {
  position: absolute;
  inset: 0;
  background: linear-gradient(to bottom, #63b3ff, #1a5a8f);
}

.pond-water {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 40%;
  background: linear-gradient(to top, #2980b9, #3498db);
  border-top-left-radius: 50% 30%;
  border-top-right-radius: 50% 30%;
}

.fountain-animation {
  position: absolute;
  bottom: 40%;
  left: 50%;
  transform: translateX(-50%);
  width: 20px;
  height: 60px;
  background: linear-gradient(to top, rgba(255, 255, 255, 0.8), transparent);
  border-radius: 10px;
  animation: fountain 1.5s ease-in-out infinite;
}

@keyframes fountain {
  0%, 100% { height: 60px; opacity: 0.8; }
  50% { height: 90px; opacity: 0.6; }
}

.tree-group {
  position: absolute;
  bottom: 40%;
  left: 15%;
  width: 40px;
  height: 80px;
}

.tree-group.right {
  left: auto;
  right: 15%;
}

.tree-group::before {
  content: '';
  position: absolute;
  bottom: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 10px;
  height: 40px;
  background: #8b4513;
  border-radius: 4px;
}

.tree-group::after {
  content: '';
  position: absolute;
  bottom: 40px;
  left: 50%;
  transform: translateX(-50%);
  width: 0;
  height: 0;
  border-left: 25px solid transparent;
  border-right: 25px solid transparent;
  border-bottom: 40px solid #2e8b57;
}

.play-button {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  z-index: 1;
}

.video-info {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  background: linear-gradient(to top, rgba(0, 0, 0, 0.5), transparent);
  color: white;
}

.video-label {
  font-size: 14px;
  font-weight: 500;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.5);
}

.fullscreen-btn {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 8px;
  border: none;
  background: rgba(255, 255, 255, 0.2);
  color: white;
  cursor: pointer;
  transition: background var(--transition-fast);
}

.fullscreen-btn:hover {
  background: rgba(255, 255, 255, 0.3);
}

.video-controls {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}

.control-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 16px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: transparent;
  color: var(--ink-2);
  font-size: 14px;
  cursor: pointer;
  transition: background var(--transition-fast), color var(--transition-fast);
}

.control-btn:hover {
  background: var(--sky-50);
  color: var(--ink);
}

@media (max-width: 768px) {
  .video-card {
    padding: 20px;
  }

  .video-controls {
    flex-direction: column;
  }
}
</style>

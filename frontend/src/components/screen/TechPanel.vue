<script setup lang="ts">
/**
 * 大屏通用面板：标题栏 + 四角标记 + 上下渐变分隔线。
 * 只负责外观，不关心内容，避免每个面板重复写角标。
 */
withDefaults(
  defineProps<{
    title: string
    sub?: string
    /** 标题右侧的小徽标，如数量 */
    badge?: string | number
    /** 内容区是否去掉内边距（地图、表格常需要） */
    flush?: boolean
  }>(),
  { sub: '', badge: '', flush: false },
)
</script>

<template>
  <section class="tech-panel">
    <header class="panel-head">
      <i class="corner tl" />
      <i class="corner tr" />
      <i class="corner bl" />
      <i class="corner br" />
      <span class="panel-title">{{ title }}</span>
      <span v-if="sub" class="panel-sub">{{ sub }}</span>
      <span class="panel-actions"><slot name="actions" /></span>
      <span v-if="badge !== ''" class="panel-badge">{{ badge }}</span>
    </header>
    <div class="panel-body" :class="{ 'is-flush': flush }">
      <slot />
    </div>
  </section>
</template>

<style scoped>
.tech-panel {
  position: relative;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
  background: linear-gradient(135deg, rgba(5, 77, 125, 0.68), rgba(2, 42, 82, 0.56));
  border: 1px solid rgba(64, 213, 255, 0.5);
  border-radius: 13px;
  box-shadow:
    inset 0 1px 0 rgba(197, 247, 255, 0.16),
    0 8px 30px rgba(0, 26, 59, 0.33),
    0 0 18px rgba(8, 183, 245, 0.13);
  backdrop-filter: blur(13px);
}

.tech-panel::before {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(90deg, rgba(64, 158, 255, 0.5), transparent 24%, transparent 76%, rgba(64, 158, 255, 0.5)) top / 100% 1px no-repeat;
}

.panel-head {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  height: 43px;
  padding: 0 15px;
  flex: none;
}

.panel-head::after {
  content: '';
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 0;
  height: 1px;
  background: linear-gradient(90deg, rgba(53, 214, 255, 0.55), rgba(53, 214, 255, 0.06));
}

.panel-title {
  flex: none;
  white-space: nowrap;
  font-size: 16px;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: #d9f1ff;
  text-shadow: 0 0 12px rgba(53, 214, 255, 0.45);
}

.panel-sub {
  font-size: 11px;
  color: rgba(180, 217, 238, 0.82);
  letter-spacing: 0.01em;
}

.panel-actions {
  display: inline-flex;
  align-items: center;
  min-width: 0;
}

.panel-actions:empty {
  display: none;
}

.panel-badge {
  margin-left: auto;
  min-width: 22px;
  padding: 0 8px;
  height: 18px;
  line-height: 18px;
  font-size: 11px;
  text-align: center;
  color: #06182c;
  background: linear-gradient(180deg, #7fe6ff, #35b6ff);
  border-radius: 9px;
  font-variant-numeric: tabular-nums;
}

.panel-body {
  position: relative;
  flex: 1;
  min-height: 0;
  padding: 4px 0 0;
  overflow: hidden;
}

.panel-body.is-flush {
  padding: 0;
}

/* 四角标记：用边框拼，避免额外 DOM */
.corner {
  position: absolute;
  width: 9px;
  height: 9px;
  border: 1px solid rgba(64, 200, 255, 0.85);
  pointer-events: none;
}

.corner.tl { top: -1px; left: -1px; border-right: 0; border-bottom: 0; }
.corner.tr { top: -1px; right: -1px; border-left: 0; border-bottom: 0; }
.corner.bl { bottom: -1px; left: -1px; border-right: 0; border-top: 0; }
.corner.br { bottom: -1px; right: -1px; border-left: 0; border-top: 0; }
</style>

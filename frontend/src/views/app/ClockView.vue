<script setup lang="ts">
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import dayjs from 'dayjs'
import { usePondStore } from '@/stores/pond'
import { useRealtimeStore } from '@/stores/realtime'
import { useUiStore } from '@/stores/ui'
import { clockApi } from '@/api/farm'
import { clockTime, duration, fullDateTime } from '@/utils/format'
import AppIcon from '@/components/base/AppIcon.vue'

const pondStore = usePondStore()
const realtime = useRealtimeStore()
const ui = useUiStore()
const { data: live } = storeToRefs(realtime)

const busy = ref(false)
const target = ref('')
const speeds = [1, 2, 4, 8]

const isPaused = computed(() => live.value?.paused ?? false)
const speed = computed(() => live.value?.speed ?? 1)
const elapsed = computed(() => duration(live.value?.elapsedMinutes))

async function act(task: () => Promise<unknown>, message: string) {
  busy.value = true
  try {
    await task()
    await realtime.refresh(pondStore.activeId)
    ui.success(message)
  } catch (e) {
    ui.error((e as Error).message)
  } finally {
    busy.value = false
  }
}

function togglePause() {
  const pondId = pondStore.activeId ?? undefined
  return act(
    () => (isPaused.value ? clockApi.resume(pondId) : clockApi.pause(pondId)),
    isPaused.value ? '仿真已继续' : '仿真已暂停',
  )
}

function setSpeed(value: number) {
  return act(() => clockApi.speed(value, pondStore.activeId ?? undefined), `倍速已切换为 ×${value}`)
}

function jump() {
  if (!target.value) {
    ui.warn('先选择要跳转的时间')
    return
  }
  return act(
    () => clockApi.setTime(target.value, pondStore.activeId ?? undefined),
    `鱼塘时间已跳转到 ${fullDateTime(target.value)}`,
  )
}

function useNow() {
  target.value = dayjs().format('YYYY-MM-DDTHH:mm')
}
</script>

<template>
  <div class="split">
    <section class="card clock-card">
      <div class="card-body">
        <div class="small muted">鱼塘当前时间</div>
        <div class="clock-display mono">{{ live ? clockTime(live.pondTime) : '—:—:—' }}</div>
        <div class="small muted">{{ live ? fullDateTime(live.pondTime) : '等待数据' }}</div>

        <div class="row" style="margin-top: 18px; gap: 8px">
          <span class="pill" :data-tone="isPaused ? 'warning' : 'success'">
            <i class="dot" :class="{ 'is-live': !isPaused }" />
            {{ isPaused ? '已暂停' : '运行中' }}
          </span>
          <span class="pill" data-tone="info">×{{ speed }}</span>
          <span class="pill" data-tone="muted">已运行 {{ elapsed }}</span>
        </div>

        <div class="divider" style="margin: 20px 0" />

        <div class="row wrap" style="gap: 8px">
          <button class="btn btn-primary" :disabled="busy" @click="togglePause">
            <AppIcon :name="isPaused ? 'play' : 'pause'" :size="13" />
            {{ isPaused ? '继续仿真' : '暂停仿真' }}
          </button>
          <span class="small muted">倍速</span>
          <button
            v-for="item in speeds"
            :key="item"
            class="btn btn-sm"
            :class="{ 'btn-primary': speed === item }"
            :disabled="busy"
            @click="setSpeed(item)"
          >
            ×{{ item }}
          </button>
        </div>

        <p class="small muted" style="margin-top: 12px">
          仿真按固定步长推进，倍速只改变推进节奏，不改变水体模型的物理参数。
        </p>
      </div>
    </section>

    <section class="card">
      <div class="card-head"><div class="card-title">跳转时间</div></div>
      <div class="card-body">
        <p class="small muted" style="margin-bottom: 14px">
          演示昼夜变化时可以直接把鱼塘时间拨到指定时刻，采样与告警仍按真实物理过程重新计算。
        </p>

        <div class="field" style="margin-bottom: 12px">
          <span class="field-label">目标时刻</span>
          <input v-model="target" class="input mono" type="datetime-local" />
          <span class="field-hint">格式与鱼塘时钟一致，精确到分钟</span>
        </div>

        <div class="row" style="gap: 8px">
          <button class="btn" @click="useNow">填入本机时间</button>
          <button class="btn" :disabled="!live" @click="target = live ? live.pondTime.slice(0, 16) : ''">
            填入鱼塘时间
          </button>
          <div class="grow" />
          <button class="btn btn-primary" :disabled="busy" @click="jump">跳转</button>
        </div>

        <div class="divider" style="margin: 20px 0" />

        <div class="kv"><span>仿真步长</span><b class="mono">见系统设置</b></div>
        <div class="kv"><span>历史保留</span><b class="mono">31 天</b></div>
        <div class="kv"><span>暂停行为</span><b>停止推进，数据冻结</b></div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.split {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
  gap: 16px;
}

.clock-display {
  font-size: 56px;
  line-height: 1.15;
  letter-spacing: -2px;
  font-weight: 500;
  margin: 6px 0 2px;
}

.kv {
  display: flex;
  justify-content: space-between;
  padding: 5px 0;
  font-size: 13px;
}

.kv span {
  color: var(--muted);
}

@media (max-width: 980px) {
  .split {
    grid-template-columns: minmax(0, 1fr);
  }
  .clock-display {
    font-size: 44px;
  }
}
</style>

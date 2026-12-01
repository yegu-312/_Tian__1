<script setup lang="ts">
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { usePondStore } from '@/stores/pond'
import { useRealtimeStore } from '@/stores/realtime'
import { useUiStore } from '@/stores/ui'
import { clockApi } from '@/api/farm'
import { clockTime, duration, fullDateTime } from '@/utils/format'

const pondStore = usePondStore()
const realtime = useRealtimeStore()
const ui = useUiStore()
const { data: live } = storeToRefs(realtime)

const busy = ref(false)
const speeds = [1, 2, 3, 4]  // 增氧机功率档位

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

function setSpeed(value: number) {
  return act(() => clockApi.speed(value, pondStore.activeId ?? undefined), `增氧档位已切换为 ${value} 档`)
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
          <span class="pill" data-tone="success">
            <i class="dot is-live" />
            实时采集中
          </span>
          <span class="pill" data-tone="info">{{ speed }} 档</span>
          <span class="pill" data-tone="muted">已运行 {{ elapsed }}</span>
        </div>

        <div class="divider" style="margin: 20px 0" />

        <div class="row wrap" style="gap: 8px">
          <span class="small muted">增氧档位</span>
          <button
            v-for="item in speeds"
            :key="item"
            class="btn btn-sm"
            :class="{ 'btn-primary': speed === item }"
            :disabled="busy"
            :title="`${item} 档（额定功率 × ${item}）`"
            @click="setSpeed(item)"
          >
            {{ item }} 档
          </button>
        </div>

        <p class="small muted" style="margin-top: 12px">
          增氧档位控制增氧机功率：档位越高产氧越快、耗电越大。当前档位会参与电费核算。
        </p>
      </div>
    </section>

    <section class="card">
      <div class="card-head"><div class="card-title">采集说明</div></div>
      <div class="card-body">
        <p class="small muted" style="margin-bottom: 14px">
          系统按真实时间采集水体数据，当前时刻的数据就是鱼塘此刻的真实状态。
        </p>

        <div class="kv"><span>采集频率</span><b class="mono">每 60 秒一次</b></div>
        <div class="kv"><span>数据推进</span><b>实时（与系统时间同步）</b></div>
        <div class="kv"><span>历史保留</span><b class="mono">31 天</b></div>
        <div class="kv"><span>当前状态</span><b>采集中</b></div>

        <div class="divider" style="margin: 20px 0" />

        <p class="small muted">
          历史曲线请前往「历史记录」查看；过去一周、一个月的趋势可前往「指标分析」按时间档切换。
        </p>
      </div>
    </section>

    <section class="card span-2">
      <div class="card-head">
        <div class="card-title">时间说明</div>
        <span class="pill" data-tone="muted">这几个概念容易混，先说清楚</span>
      </div>
      <div class="card-body">
        <div class="rules">
          <div class="rule">
            <span class="rule-no">1</span>
            <div>
              <strong>鱼塘时间 ≠ 现实时间</strong>
              <p>系统按固定步长推进鱼塘时钟，和电脑时间无关。×1 时大约 1 分钟对应 1 分钟，切到 ×8 只是加快演示节奏，水体模型的物理参数不变。</p>
            </div>
          </div>
          <div class="rule">
            <span class="rule-no">2</span>
            <div>
              <strong>暂停会冻结采样</strong>
              <p>暂停后不再产生新的溶氧点，阈值判断和告警一并停止；恢复后从断点继续，不会补算中间那段。</p>
            </div>
          </div>
          <div class="rule">
            <span class="rule-no">3</span>
            <div>
              <strong>跳转只影响往后</strong>
              <p>把时间拨到未来不会提前生成数据，拨回过去也不会重算历史。已经采样过的部分保持不动，历史默认保留 31 天。</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.span-2 {
  grid-column: span 2;
}

.rules {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 18px;
}

.rule {
  display: flex;
  gap: 10px;
}

.rule-no {
  flex: 0 0 20px;
  height: 20px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-size: 11px;
  color: var(--primary);
  background: var(--primary-soft, rgba(18, 101, 122, 0.1));
}

.rule strong {
  display: block;
  font-size: 13px;
  margin-bottom: 4px;
}

.rule p {
  margin: 0;
  font-size: 12px;
  line-height: 1.7;
  color: var(--muted);
}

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
  .rules {
    grid-template-columns: minmax(0, 1fr);
  }

  .split {
    grid-template-columns: minmax(0, 1fr);
  }
  .clock-display {
    font-size: 44px;
  }
}
</style>

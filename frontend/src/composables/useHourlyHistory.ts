import { ref, watch, type Ref } from 'vue'
import dayjs from 'dayjs'
import { historyApi } from '@/api/farm'
import type { HistoryPoint } from '@/api/types'

/**
 * 读取最近 N 小时的降采样历史，作为趋势图的数据源。
 * 实时接口只保留最近一段内存采样；历史接口能让坐标轴按小时展开。
 */
export function useHourlyHistory(pondId: Ref<number | null>, hours = 12) {
  const points = ref<HistoryPoint[]>([])
  const loading = ref(false)

  async function load() {
    const id = pondId.value
    if (!id) {
      points.value = []
      return
    }
    const to = dayjs()
    const from = to.subtract(hours, 'hour')
    loading.value = true
    try {
      const series = await historyApi.series(
        id,
        from.format('YYYY-MM-DDTHH:mm:ss'),
        to.format('YYYY-MM-DDTHH:mm:ss'),
      )
      points.value = series.points ?? []
    } catch (error) {
      console.error('小时趋势加载失败', error)
      points.value = []
    } finally {
      loading.value = false
    }
  }

  watch(pondId, () => void load(), { immediate: true })

  return { points, loading, reload: load }
}

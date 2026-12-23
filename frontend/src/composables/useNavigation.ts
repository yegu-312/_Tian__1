import { useRouter } from 'vue-router'
import { usePondStore } from '@/stores/pond'
import { useUiStore } from '@/stores/ui'

/** 侧栏和调度页复用同一个窗口。只变更 hash 路由，切塘时保留已预热的场景。 */
export function useNavigation() {
  const router = useRouter()
  const ponds = usePondStore()
  const ui = useUiStore()

  function openTwin() {
    const query = ponds.activeId ? { pondId: ponds.activeId } : {}
    const { href } = router.resolve({ name: 'twin', query })
    const target = window.open(href, 'aquaguard-twin')
    if (!target) {
      ui.warn('数字孪生窗口被拦截，请允许本站打开弹窗后重试。')
      return
    }
    target.focus()
  }

  function activate(path: string) {
    if (path === '/twin') return openTwin()
    void router.push(path)
  }

  return { activate, openTwin }
}

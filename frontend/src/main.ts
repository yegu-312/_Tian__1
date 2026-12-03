import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import { onUnauthorized } from './api/client'
import { useAuthStore } from './stores/auth'
import { useRealtimeStore } from './stores/realtime'

// 设计系统
import './styles/tokens.css'
import './styles/theme-tech.css'
import './styles/base.css'

// 日期库
import { zhCN } from 'date-fns/locale'
import { setDefaultOptions } from 'date-fns'
setDefaultOptions({ locale: zhCN })

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)

// 会话失效统一收口：清本地用户、停轮询、回登录页
onUnauthorized(() => {
  const auth = useAuthStore(pinia)
  const realtime = useRealtimeStore(pinia)
  auth.clear()
  realtime.reset()
  if (!router.currentRoute.value.path.startsWith('/login')) {
    router.push({ path: '/login', query: { redirect: router.currentRoute.value.fullPath } })
  }
})

app.mount('#app')

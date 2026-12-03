import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router'
import { techRoutes } from './tech-routes'
import { createTechRouterGuard } from './tech-routes'

const routes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login',
    component: () => import('@/views/LoginView.vue'),
    meta: { public: true, title: '登录' },
  },
  {
    path: '/verify',
    name: 'verify',
    component: () => import('@/views/VerifyView.vue'),
    meta: { requiresAuth: true, title: '实名认证' },
  },
  ...techRoutes,
  { path: '/:pathMatch(.*)*', redirect: '/dashboard' },
]

const router = createRouter({
  history: createWebHashHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
})

createTechRouterGuard(router)

export default router

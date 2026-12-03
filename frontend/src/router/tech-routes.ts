import type { RouteRecordRaw } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

/**
 * 科技主题路由配置
 * 使用新的 TechAppShell 布局和现代化组件
 */

export const techRoutes: RouteRecordRaw[] = [
  {
    path: '/',
    component: () => import('@/layouts/TechAppShell.vue'),
    meta: { requiresAuth: true },
    children: [
      { path: '', redirect: '/dashboard' },
      {
        path: 'dashboard',
        name: 'dashboard',
        component: () => import('@/views/app/TechOverview.vue'),
        meta: {
          title: '智慧控制中心',
          sub: '实时监控 · 智能预警 · 精准控制',
          icon: '📊'
        },
      },
      {
        path: 'monitor',
        name: 'monitor',
        component: () => import('@/views/app/TechOverview.vue'), // 临时使用同一个
        meta: {
          title: '实时监控',
          sub: '多维度水质数据可视化',
          icon: '👁️'
        },
      },
      {
        path: 'water',
        name: 'water',
        component: () => import('@/views/app/WaterView.vue'),
        meta: {
          title: '水质分析',
          sub: '溶氧、水温、pH、氨氮核心指标',
          icon: '💧'
        },
      },
      {
        path: 'analysis',
        name: 'analysis',
        component: () => import('@/views/app/MetricView.vue'),
        meta: {
          needsPond: true,
          title: '指标分析',
          sub: '单指标走势、分布与趋势预测',
          icon: '📈'
        },
      },
      {
        path: 'alerts',
        name: 'alerts',
        component: () => import('@/views/app/AlertsView.vue'),
        meta: {
          title: '告警中心',
          sub: '实时告警监控与处理',
          icon: '🚨'
        },
      },
      {
        path: 'devices',
        name: 'devices',
        component: () => import('@/views/app/AeratorView.vue'),
        meta: {
          needsPond: true,
          title: '设备控制',
          sub: '增氧机、喂食器等设备管理',
          icon: '⚙️'
        },
      },
      {
        path: 'ponds',
        name: 'ponds',
        component: () => import('@/views/app/PondsView.vue'),
        meta: {
          title: '鱼塘管理',
          sub: '多塘切换、参数配置与管理',
          icon: '🐟'
        },
      },
      {
        path: 'energy',
        name: 'energy',
        component: () => import('@/views/app/ElectricityView.vue'),
        meta: {
          needsPond: true,
          title: '能耗管理',
          sub: '电费统计与节能优化',
          icon: '⚡'
        },
      },
      {
        path: 'vision',
        name: 'vision',
        component: () => import('@/components/vision/IntrusionMonitor.vue'),
        meta: {
          title: '智能识别',
          sub: 'YOLOv8 人员入侵检测',
          icon: '👁️‍🗨️'
        },
      },
      {
        path: 'settings',
        name: 'settings',
        component: () => import('@/views/app/SettingsView.vue'),
        meta: {
          title: '系统设置',
          sub: '个性化配置与安全管理',
          icon: '⚙️'
        },
      },
    ],
  },
  {
    path: '/admin',
    component: () => import('@/layouts/TechAppShell.vue'),
    meta: { requiresAuth: true, roles: ['admin'] },
    children: [
      { path: '', redirect: '/admin/overview' },
      {
        path: 'overview',
        name: 'admin-overview',
        component: () => import('@/views/admin/AdminOverviewView.vue'),
        meta: {
          title: '运营总览',
          sub: '平台数据监控与统计分析',
          icon: '📊'
        },
      },
      {
        path: 'users',
        name: 'admin-users',
        component: () => import('@/views/admin/AdminUsersView.vue'),
        meta: {
          title: '用户管理',
          sub: '账号权限与身份验证',
          icon: '👥'
        },
      },
      {
        path: 'ponds',
        name: 'admin-ponds',
        component: () => import('@/views/admin/AdminPondsView.vue'),
        meta: {
          title: '鱼塘管理',
          sub: '全平台塘口配置与监控',
          icon: '🐟'
        },
      },
      {
        path: 'applies',
        name: 'admin-applies',
        component: () => import('@/views/admin/AdminAppliesView.vue'),
        meta: {
          title: '审批中心',
          sub: '建塘申请审核与处理',
          icon: '✅'
        },
      },
      {
        path: 'notices',
        name: 'admin-notices',
        component: () => import('@/views/admin/AdminNoticesView.vue'),
        meta: {
          title: '通知管理',
          sub: '公告发布与消息推送',
          icon: '📢'
        },
      },
      {
        path: 'alerts',
        name: 'admin-alerts',
        component: () => import('@/views/admin/AdminAlertsView.vue'),
        meta: {
          title: '告警总览',
          sub: '全平台告警监控与分析',
          icon: '🚨'
        },
      },
      {
        path: 'logs',
        name: 'admin-logs',
        component: () => import('@/views/admin/AdminLogsView.vue'),
        meta: {
          title: '操作日志',
          sub: '系统操作审计与追溯',
          icon: '📋'
        },
      },
      {
        path: 'settings',
        name: 'admin-settings',
        component: () => import('@/views/admin/AdminSettingsView.vue'),
        meta: {
          title: '平台配置',
          sub: '系统参数与高级设置',
          icon: '⚙️'
        },
      },
    ],
  },
  {
    path: '/screen',
    name: 'screen',
    component: () => import('@/views/ScreenView.vue'),
    meta: {
      requiresAuth: true,
      roles: ['admin'],
      title: '数据大屏',
      sub: '全局可视化监控中心'
    },
  },
]

/**
 * 创建科技主题的路由守卫
 */
export function createTechRouterGuard(router: any) {
  router.beforeEach(async (to: any) => {
    const auth = useAuthStore()

    // 刷新页面后先用后端会话校正本地缓存
    if (!auth.verified && to.meta.requiresAuth) {
      await auth.fetchMe()
    }

    if (to.meta.public) {
      if (auth.isAuthenticated) {
        return auth.isAdmin ? '/admin/overview' : '/dashboard'
      }
      return true
    }

    if (to.meta.requiresAuth && !auth.isAuthenticated) {
      return { path: '/login', query: { redirect: to.fullPath } }
    }

    // 未实名：除认证页外一律拦回，管理员不参与
    if (auth.isAuthenticated && !auth.isAdmin && auth.user?.verified === false && to.path !== '/verify') {
      return '/verify'
    }

    const roles = to.meta.roles as string[] | undefined
    if (roles && !roles.includes(auth.user?.role ?? '')) {
      return auth.isAdmin ? '/admin/overview' : '/dashboard'
    }

    return true
  })

  router.afterEach((to: any) => {
    const title = (to.meta.title as string) || 'AquaGuard'
    const subtitle = (to.meta.sub as string) || '智慧鱼塘管理系统'
    document.title = `${title} · ${subtitle}`

    // 添加页面切换动画
    const app = document.querySelector('.tech-app-shell')
    if (app) {
      app.classList.add('page-transition')
      setTimeout(() => {
        app.classList.remove('page-transition')
      }, 300)
    }
  })
}

/**
 * 获取科技主题的菜单配置
 */
export function getTechMenuConfig(isAdmin: boolean = false) {
  const farmMenu = [
    {
      title: '监控中心',
      items: [
        { path: '/dashboard', label: '控制中心', icon: '📊' },
        { path: '/monitor', label: '实时监控', icon: '👁️' },
        { path: '/water', label: '水质分析', icon: '💧' },
        { path: '/analysis', label: '指标分析', icon: '📈' },
        { path: '/alerts', label: '告警中心', icon: '🚨' },
      ]
    },
    {
      title: '设备控制',
      items: [
        { path: '/devices', label: '设备管理', icon: '⚙️' },
        { path: '/vision', label: '智能识别', icon: '👁️‍🗨️' },
        { path: '/energy', label: '能耗管理', icon: '⚡' },
      ]
    },
    {
      title: '管理配置',
      items: [
        { path: '/ponds', label: '鱼塘管理', icon: '🐟' },
        { path: '/settings', label: '系统设置', icon: '⚙️' },
      ]
    }
  ]

  const adminMenu = [
    {
      title: '运营监控',
      items: [
        { path: '/admin/overview', label: '运营总览', icon: '📊' },
        { path: '/screen', label: '数据大屏', icon: '🖥️' },
        { path: '/admin/alerts', label: '告警总览', icon: '🚨' },
      ]
    },
    {
      title: '用户管理',
      items: [
        { path: '/admin/users', label: '用户管理', icon: '👥' },
        { path: '/admin/ponds', label: '鱼塘管理', icon: '🐟' },
        { path: '/admin/applies', label: '审批中心', icon: '✅' },
      ]
    },
    {
      title: '系统管理',
      items: [
        { path: '/admin/notices', label: '通知管理', icon: '📢' },
        { path: '/admin/logs', label: '操作日志', icon: '📋' },
        { path: '/admin/settings', label: '平台配置', icon: '⚙️' },
      ]
    }
  ]

  return isAdmin ? adminMenu : farmMenu
}
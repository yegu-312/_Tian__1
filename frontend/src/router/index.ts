import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const Shell = () => import('@/layouts/AppShellReference.vue')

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
  {
    path: '/',
    component: Shell,
    meta: { requiresAuth: true },
    children: [
      { path: '', redirect: '/overview' },
      {
        path: 'overview',
        name: 'overview',
        component: () => import('@/views/app/OverviewView.vue'),
        meta: { title: '鱼塘运行总览', sub: '溶氧、水温与增氧机的实时状态' },
      },
      {
        path: 'water',
        name: 'water',
        component: () => import('@/views/app/WaterView.vue'),
        meta: { title: '水质检测', sub: '溶氧、水温、pH、氨氮四项核心指标' },
      },
      {
        path: 'metric-do',
        name: 'metric',
        component: () => import('@/views/app/MetricView.vue'),
        meta: { needsPond: true, title: '指标分析', sub: '单指标走势、分布与逐段明细' },
      },
      {
        path: 'history',
        name: 'history',
        component: () => import('@/views/app/HistoryView.vue'),
        meta: { needsPond: true, title: '历史记录', sub: '按鱼塘时间回看溶氧、水温与增氧机状态' },
      },
      {
        path: 'aerator',
        name: 'aerator',
        component: () => import('@/views/app/AeratorView.vue'),
        meta: { needsPond: true, title: '增氧策略', sub: '自动阈值控制与手动增氧开关' },
      },
      {
        path: 'clock',
        name: 'clock',
        component: () => import('@/views/app/ClockView.vue'),
        meta: { needsPond: true, title: '鱼塘时钟', sub: '实时采集状态与增氧档位' },
      },
      {
        path: 'electricity',
        name: 'electricity',
        component: () => import('@/views/app/ElectricityView.vue'),
        meta: { needsPond: true, title: '电价管理', sub: '峰平谷时段必须完整覆盖 0 - 24 点' },
      },
      {
        path: 'smart',
        name: 'smart',
        component: () => import('@/views/app/SmartView.vue'),
        meta: { needsPond: true, title: '智能调度与预测评估', sub: '对比增氧策略、用电成本与溶氧预测精度' },
      },
      {
        path: 'ponds',
        name: 'ponds',
        component: () => import('@/views/app/PondsView.vue'),
        meta: { title: '鱼塘管理', sub: '新增鱼塘并在多塘之间切换、对比' },
      },
      {
        path: 'pond-apply',
        name: 'pond-apply',
        component: () => import('@/views/app/PondApplyView.vue'),
        meta: { title: '建塘申请', sub: '填写档案与参数后提交审核' },
      },
      {
        path: 'pond',
        name: 'pond',
        component: () => import('@/views/app/PondView.vue'),
        meta: { needsPond: true, title: '水体参数', sub: '水体模型的产氧、耗氧与温度参数' },
      },
      {
        path: 'alerts',
        name: 'alerts',
        component: () => import('@/views/app/AlertsView.vue'),
        meta: { title: '告警中心', sub: '查看告警等级并确认处理' },
      },
      {
        path: 'logs',
        name: 'logs',
        component: () => import('@/views/app/LogsView.vue'),
        meta: { title: '操作日志', sub: '人的操作记录与增氧机的动作记录' },
      },
      {
        path: 'settings',
        name: 'settings',
        component: () => import('@/views/app/SettingsView.vue'),
        meta: { title: '系统设置', sub: '计算步长、账号安全与系统重置' },
      },
    ],
  },
  {
    path: '/admin',
    component: Shell,
    meta: { requiresAuth: true, roles: ['admin'] },
    children: [
      { path: '', redirect: '/admin/overview' },
      {
        path: 'overview',
        name: 'admin-overview',
        component: () => import('@/views/admin/AdminOverviewView.vue'),
        meta: { title: '平台总览', sub: '鱼塘、用户与待办审批的整体情况' },
      },
      {
        path: 'users',
        name: 'admin-users',
        component: () => import('@/views/admin/AdminUsersView.vue'),
        meta: { title: '用户管理', sub: '养殖户账号、归属鱼塘与启停状态' },
      },
      {
        path: 'ponds',
        name: 'admin-ponds',
        component: () => import('@/views/admin/AdminPondsView.vue'),
        meta: { title: '鱼塘管理', sub: '全平台塘口清册与归属' },
      },
      {
        path: 'applies',
        name: 'admin-applies',
        component: () => import('@/views/admin/AdminAppliesView.vue'),
        meta: { title: '建塘审批', sub: '审核新建与处置申请' },
      },
      {
        path: 'notices',
        name: 'admin-notices',
        component: () => import('@/views/admin/AdminNoticesView.vue'),
        meta: { title: '公告通知', sub: '发布给养殖户的公告' },
      },
      {
        path: 'alerts',
        name: 'admin-alerts',
        component: () => import('@/views/admin/AdminAlertsView.vue'),
        meta: { title: '告警总览', sub: '全平台告警与确认情况' },
      },
      {
        path: 'logs',
        name: 'admin-logs',
        component: () => import('@/views/admin/AdminLogsView.vue'),
        meta: { title: '操作日志', sub: '全平台操作审计' },
      },
      {
        path: 'settings',
        name: 'admin-settings',
        component: () => import('@/views/admin/AdminSettingsView.vue'),
        meta: { title: '平台设置', sub: '注册开关与数据保留策略' },
      },
    ],
  },
  {
    path: '/twin',
    component: () => import('@/layouts/TwinShell.vue'),
    meta: { requiresAuth: true, roles: ['farmer'], title: '数字孪生中心' },
    children: [{ path: '', name: 'twin', component: () => import('@/views/TwinView.vue') }],
  },
  {
    path: '/mobile',
    component: () => import('@/views/MobileView.vue'),
    meta: { requiresAuth: true, roles: ['farmer'], title: '移动值守' },
  },
  {
    path: '/screen/region/:code',
    component: () => import('@/views/RegionView.vue'),
    meta: { requiresAuth: true, roles: ['admin'], title: '区域详情' },
  },
  {
    path: '/screen',
    name: 'screen',
    component: () => import('@/views/ScreenView.vue'),
    meta: { requiresAuth: true, roles: ['admin'], title: '数据大屏' },
  },
  { path: '/:pathMatch(.*)*', redirect: '/overview' },
]

const router = createRouter({
  history: createWebHashHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()

  // 刷新页面后先用后端会话校正本地缓存，避免拿着过期缓存进页面
  if (!auth.verified && to.meta.requiresAuth) {
    await auth.fetchMe()
  }

  if (to.path === '/overview' && !auth.isAdmin && !to.query.desktop && window.matchMedia('(max-width: 760px)').matches) {
    return '/mobile'
  }
  if (to.meta.public) {
    if (auth.isAuthenticated) {
      return auth.isAdmin ? '/screen' : '/overview'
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
    return auth.isAdmin ? '/screen' : '/overview'
  }

  return true
})

router.afterEach((to) => {
  const title = (to.meta.title as string) || 'AquaGuard'
  document.title = `${title} · AquaGuard`
})

export default router

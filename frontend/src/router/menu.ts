export interface MenuItem {
  path: string
  label: string
  icon: string
  badge?: number
  /** 扁平化后用于侧栏分组标题 */
  group?: string
}

export interface MenuGroup {
  title: string
  items: MenuItem[]
}

export const farmMenu: MenuGroup[] = [
  {
    title: '监控',
    items: [
      { path: '/overview', label: '控制中心', icon: 'gauge' },
      { path: '/twin', label: '数字孪生 ↗', icon: 'monitor' },
      { path: '/water', label: '水质检测', icon: 'droplet' },
      { path: '/metric-do', label: '指标分析', icon: 'chart' },
      { path: '/alerts', label: '告警中心', icon: 'bell' },
      { path: '/logs', label: '操作日志', icon: 'list' },
    ],
  },
  {
    title: '控制',
    items: [
      { path: '/aerator', label: '增氧策略', icon: 'fan' },
      { path: '/clock', label: '鱼塘时钟', icon: 'clock' },
      { path: '/electricity', label: '电价管理', icon: 'bolt' },
      { path: '/smart', label: '智能调度', icon: 'chart' },
    ],
  },
  {
    title: '塘口',
    items: [
      { path: '/ponds', label: '鱼塘管理', icon: 'grid' },
      { path: '/pond-apply', label: '建塘申请', icon: 'plus' },
      { path: '/pond', label: '水体参数', icon: 'waves' },
    ],
  },
  {
    title: '运维',
    items: [{ path: '/settings', label: '系统设置', icon: 'sliders' }],
  },
]

export const adminMenu: MenuGroup[] = [
  {
    title: '平台',
    items: [
      { path: '/admin/overview', label: '平台总览', icon: 'gauge' },
      { path: '/admin/users', label: '用户管理', icon: 'users' },
      { path: '/admin/ponds', label: '鱼塘管理', icon: 'grid' },
    ],
  },
  {
    title: '审批与运营',
    items: [
      { path: '/admin/applies', label: '建塘审批', icon: 'check' },
      { path: '/admin/notices', label: '公告通知', icon: 'megaphone' },
      { path: '/admin/alerts', label: '告警总览', icon: 'bell' },
    ],
  },
  {
    title: '系统',
    items: [
      { path: '/admin/logs', label: '操作日志', icon: 'list' },
      { path: '/admin/settings', label: '平台设置', icon: 'sliders' },
      { path: '/screen', label: '数据大屏', icon: 'monitor' },
    ],
  },
]

/** 侧栏按扁平列表渲染，分组标题挂在每一项的 group 上 */
export function flattenMenu(groups: MenuGroup[]): MenuItem[] {
  return groups.flatMap((group) => group.items.map((item) => ({ ...item, group: group.title })))
}

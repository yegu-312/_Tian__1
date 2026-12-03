/**
 * 科技主题菜单配置
 * 包含现代化的图标和分组
 */

import type { MenuItem, MenuGroup } from './menu'

/**
 * 养殖户端菜单配置
 */
export const farmTechMenu: MenuGroup[] = [
  {
    title: '监控中心',
    icon: '👁️',
    items: [
      {
        path: '/dashboard',
        label: '控制中心',
        icon: '📊',
        description: '实时监控与数据总览'
      },
      {
        path: '/monitor',
        label: '实时监控',
        icon: '👁️',
        description: '多维度水质数据可视化'
      },
      {
        path: '/water',
        label: '水质分析',
        icon: '💧',
        description: '溶氧、水温、pH、氨氮核心指标'
      },
      {
        path: '/analysis',
        label: '指标分析',
        icon: '📈',
        description: '单指标走势、分布与趋势预测',
        needsPond: true
      },
      {
        path: '/alerts',
        label: '告警中心',
        icon: '🚨',
        description: '实时告警监控与处理'
      },
    ]
  },
  {
    title: '设备控制',
    icon: '⚙️',
    items: [
      {
        path: '/devices',
        label: '设备管理',
        icon: '⚙️',
        description: '增氧机、喂食器等设备控制',
        needsPond: true
      },
      {
        path: '/vision',
        label: '智能识别',
        icon: '👁️‍🗨️',
        description: 'YOLOv8 人员入侵检测'
      },
      {
        path: '/energy',
        label: '能耗管理',
        icon: '⚡',
        description: '电费统计与节能优化',
        needsPond: true
      },
    ]
  },
  {
    title: '管理配置',
    icon: '🐟',
    items: [
      {
        path: '/ponds',
        label: '鱼塘管理',
        icon: '🐟',
        description: '多塘切换、参数配置与管理'
      },
      {
        path: '/logs',
        label: '操作日志',
        icon: '📋',
        description: '操作记录与事件追溯'
      },
      {
        path: '/settings',
        label: '系统设置',
        icon: '⚙️',
        description: '个性化配置与安全管理'
      },
    ]
  }
]

/**
 * 管理端菜单配置
 */
export const adminTechMenu: MenuGroup[] = [
  {
    title: '运营监控',
    icon: '📊',
    items: [
      {
        path: '/admin/overview',
        label: '运营总览',
        icon: '📊',
        description: '平台数据监控与统计分析'
      },
      {
        path: '/screen',
        label: '数据大屏',
        icon: '🖥️',
        description: '全局可视化监控中心'
      },
      {
        path: '/admin/alerts',
        label: '告警总览',
        icon: '🚨',
        description: '全平台告警监控与分析'
      },
    ]
  },
  {
    title: '用户管理',
    icon: '👥',
    items: [
      {
        path: '/admin/users',
        label: '用户管理',
        icon: '👥',
        description: '账号权限与身份验证'
      },
      {
        path: '/admin/ponds',
        label: '鱼塘管理',
        icon: '🐟',
        description: '全平台塘口配置与监控'
      },
      {
        path: '/admin/applies',
        label: '审批中心',
        icon: '✅',
        description: '建塘申请审核与处理'
      },
    ]
  },
  {
    title: '系统管理',
    icon: '⚙️',
    items: [
      {
        path: '/admin/notices',
        label: '通知管理',
        icon: '📢',
        description: '公告发布与消息推送'
      },
      {
        path: '/admin/logs',
        label: '操作日志',
        icon: '📋',
        description: '系统操作审计与追溯'
      },
      {
        path: '/admin/settings',
        label: '平台配置',
        icon: '⚙️',
        description: '系统参数与高级设置'
      },
    ]
  }
]

/**
 * 获取科技主题菜单
 */
export function getTechMenu(isAdmin: boolean = false): MenuGroup[] {
  return isAdmin ? adminTechMenu : farmTechMenu
}

/**
 * 扁平化菜单项，用于侧边栏
 */
export function flattenTechMenu(isAdmin: boolean = false): Array<MenuItem & { group: string }> {
  const menu = getTechMenu(isAdmin)
  const items: Array<MenuItem & { group: string }> = []

  menu.forEach(group => {
    group.items.forEach(item => {
      items.push({
        ...item,
        group: group.title
      })
    })
  })

  return items
}

/**
 * 根据路径获取菜单项
 */
export function findTechMenuItem(path: string, isAdmin: boolean = false): (MenuItem & { group: string }) | null {
  const items = flattenTechMenu(isAdmin)
  return items.find(item => item.path === path) || null
}

/**
 * 获取面包屑导航
 */
export function getTechBreadcrumb(path: string, isAdmin: boolean = false): Array<{ label: string, path?: string }> {
  const items = flattenTechMenu(isAdmin)
  const currentItem = items.find(item => item.path === path)

  if (!currentItem) {
    return []
  }

  return [
    { label: currentItem.group },
    { label: currentItem.label, path: currentItem.path }
  ]
}
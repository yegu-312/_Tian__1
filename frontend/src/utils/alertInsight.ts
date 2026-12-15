export type AlertMetric = 'do' | 'temperature' | 'ph' | 'ammonia' | 'other'

export interface AlertInsight {
  metric: AlertMetric
  metricLabel: string
  icon: string
  rule: string
  impact: string
  actions: string[]
}

const fallback: AlertInsight = {
  metric: 'other',
  metricLabel: '环境异常',
  icon: 'bell',
  rule: '监测指标触发平台告警规则',
  impact: '需要结合现场情况确认异常来源。',
  actions: ['查看附近时段的指标曲线', '到塘边确认设备和鱼群状态'],
}

const insights: Record<string, AlertInsight> = {
  do_safety_floor: {
    metric: 'do',
    metricLabel: '溶氧',
    icon: 'droplet',
    rule: '溶氧跌破安全下限',
    impact: '鱼虾可能出现浮头、应激，严重时会窒息死亡。',
    actions: ['立即开启增氧机', '到塘边确认增氧设备和鱼群状态', '持续观察 30 分钟，确认溶氧回升'],
  },
  do_on_threshold: {
    metric: 'do',
    metricLabel: '溶氧',
    icon: 'droplet',
    rule: '溶氧低于开机阈值',
    impact: '水体进入低氧区间，夜间和凌晨的缺氧风险会继续升高。',
    actions: ['提前开启增氧机', '减少当晚投喂量', '关注夜间溶氧曲线'],
  },
  temperature_high: {
    metric: 'temperature',
    metricLabel: '水温',
    icon: 'sun',
    rule: '水温高于适宜上限',
    impact: '高温会降低溶氧饱和度，同时增加鱼虾耗氧和病害风险。',
    actions: ['加深水位或适量换水降温', '开启增氧机', '减少中午和下午投喂'],
  },
  temperature_low: {
    metric: 'temperature',
    metricLabel: '水温',
    icon: 'thermometer',
    rule: '水温低于适宜下限',
    impact: '低温会降低摄食和生长速度，鱼虾应激反应增强。',
    actions: ['减少投喂', '关注天气变化', '必要时加深水位保温'],
  },
  ph_too_high: {
    metric: 'ph',
    metricLabel: 'pH',
    icon: 'flask',
    rule: 'pH 高于适宜上限',
    impact: '碱性过强会刺激鱼虾鳃组织，并提高氨氮毒性。',
    actions: ['适量换水', '使用有机酸调节 pH', '复测 pH 和氨氮'],
  },
  ph_too_low: {
    metric: 'ph',
    metricLabel: 'pH',
    icon: 'flask',
    rule: 'pH 低于适宜下限',
    impact: '酸性水体容易造成鱼虾应激，并影响藻类和水质稳定。',
    actions: ['适量换水', '使用生石灰或缓冲剂调节', '复测 pH'],
  },
  ammonia_high: {
    metric: 'ammonia',
    metricLabel: '氨氮',
    icon: 'waves',
    rule: '氨氮高于适宜上限',
    impact: '氨氮偏高会损伤鱼虾鳃组织，降低摄食和抗病能力。',
    actions: ['适量换水', '开启增氧机促进氨氮转化', '减少投喂并复测氨氮'],
  },
  camera_person_detected: {
    metric: 'other',
    metricLabel: '摄像头识别',
    icon: 'camera',
    rule: '连续抓拍均检测到人员',
    impact: '摄像头检测到人员，系统无法仅凭画面确认其身份或意图。',
    actions: ['查看摄像头实时画面核实人员身份', '联系现场人员确认情况'],
  },
  intrusion: {
    metric: 'other',
    metricLabel: '人员闯入',
    icon: 'camera',
    rule: '监控区域检测到非工作人员',
    impact: '可能存在偷捕、破坏设备或人员落水风险，需要立即核实。',
    actions: ['查看实时画面确认人员身份', '联系现场负责人处置', '必要时保存截图并报警'],
  },
  drowning_risk: {
    metric: 'other',
    metricLabel: '水域安全',
    icon: 'waves',
    rule: '水域内人员连续停留',
    impact: '人员可能落水或在水域内停留过久，存在溺水风险。',
    actions: ['立即查看实时画面', '联系现场人员前往水域确认', '必要时启动应急救援'],
  },
}

export function alertInsight(alertType: string): AlertInsight {
  return insights[alertType] ?? fallback
}

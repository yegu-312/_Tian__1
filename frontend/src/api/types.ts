/**
 * 后端契约类型
 * 与 com.example.fished.vo / dto 一一对应，字段顺序不影响使用，但不要随手改名。
 */

/** 统一响应包装，code === 200 视为成功 */
export interface ApiResult<T> {
  code: number
  message: string
  data: T
  timestamp: string
}

export interface PageResult<T> {
  total: number
  pages: number
  current: number
  size: number
  records: T[]
}

/* ------------------------------------------------------------------ 账号 */
export type UserRole = 'admin' | 'farmer'

export interface LoginUser {
  id: number
  username: string
  displayName: string
  role: UserRole
  /** 是否已完成实名认证（管理员恒为 true） */
  verified?: boolean
}

export interface RegisterPayload {
  username: string
  displayName: string
  password: string
  confirmPassword: string
  /** 不传时后端按养殖户处理 */
  role?: UserRole
}

export interface AccountUpdatePayload {
  currentPassword: string
  newUsername?: string
  newPassword?: string
}

/* ------------------------------------------------------------------ 鱼塘 */
export type PondLifecycle = 'draft' | 'active' | 'dispose_pending' | 'rejected' | 'closed'

export interface Pond {
  id: number
  pondName: string
  pondTime: string | null
  currentDo: number
  temperature: number
  ph: number
  aeratorOn: boolean
  paused: boolean
  speed: number
  addressRegion: string | null
  addressDetail: string | null
  areaMu: number | null
  avgDepth: number | null
  cultureMode: string | null
  species: string | null
  fryCount: number | null
  stockingDate: string | null
  status: string | null
  ownerId: number | null
  lifecycle: PondLifecycle | null
  lifecycleDesc: string | null
}

export interface PondConfig {
  id: number
  pondName: string
  temperatureMode: string
  temperatureModeDesc: string
  baseTemperature: number
  dailyAmplitude: number
  doMin: number
  doMax: number
  produceCoefficient: number
  consumeCoefficient: number
  aeratorRate: number
  aeratorPowerKw: number
  addressRegion: string | null
  addressDetail: string | null
  areaMu: number | null
  avgDepth: number | null
  cultureMode: string | null
  waterSource: string | null
  manager: string | null
  species: string | null
  frySource: string | null
  fryCount: number | null
  stockingDate: string | null
  status: string | null
  ownerId: number | null
  lifecycle: PondLifecycle | null
}

/* --------------------------------------------------------------- 实时监控 */
export interface DoPoint {
  minuteOffset: number
  doValue: number
  temperature: number
  aeratorOn: boolean
  ph: number
  ammonia: number
  pondTime?: string | null
}

export interface Thresholds {
  safetyFloor: number
  onThreshold: number
  offThreshold: number
}

export interface TemperatureStatus {
  comfortMin: number
  comfortMax: number
  status: string
  statusDesc: string
}

export interface PhStatus {
  value: number
  statusCode: string
  statusDesc: string
  comfortMin: number
  comfortMax: number
}

export interface Realtime {
  pondTime: string
  currentDo: number
  temperature: number
  aeratorOn: boolean
  paused: boolean
  speed: number
  elapsedMinutes: number
  ph: number
  ammonia: number
  history: DoPoint[]
  prediction: DoPoint[]
  thresholds: Thresholds
  temperatureStatus: TemperatureStatus
  phStatus: PhStatus
  predictionNote: string
}

export interface PondRealtime {
  pondId: number
  pondName: string
  realtime: Realtime
}

export interface RealtimeQuery {
  pondId?: number
  predictMinutes?: number
  historyLimit?: number
}

/* --------------------------------------------------------------- 增氧策略 */
export interface AeratorStrategy {
  id: number
  pondId: number
  mode: string
  modeDesc: string
  onThreshold: number
  offThreshold: number
  safetyFloor: number
  predictMinutes: number
  manualOn: boolean
}

export interface AeratorStrategyPayload {
  mode: 'auto' | 'manual'
  onThreshold: number
  offThreshold: number
  safetyFloor: number
  predictMinutes: number
  manualOn: boolean
}

/* --------------------------------------------------------------- 历史记录 */
export interface HistoryPoint {
  time: string
  doValue: number
  temperature: number
  aeratorOn: boolean
  ph: number
  ammonia: number
}

export interface HistorySummary {
  avgDo: number
  minDo: number
  maxDo: number
  avgTemperature: number
  minTemperature: number
  maxTemperature: number
  aeratorMinutes: number
  lowDoMinutes: number
  onThreshold: number
  offThreshold: number
  safetyFloor: number
  avgPh: number
  minPh: number
  maxPh: number
}

export interface HistorySeries {
  pondId: number
  pondName: string
  from: string
  to: string
  currentPondTime: string
  retentionDays: number
  bucketMinutes: number
  sampleCount: number
  summary: HistorySummary
  points: HistoryPoint[]
}

/* ------------------------------------------------------------------ 电价 */
export interface PricePeriod {
  periodType: string
  periodDesc: string
  startHour: number
  endHour: number
  price: number
}

export interface ElectricityCurrent {
  periodType: string
  periodDesc: string
  price: number
  pondTime: string
}

export interface Electricity {
  periods: PricePeriod[]
  hourlyPrices: number[]
  current: ElectricityCurrent
}

export interface CostSummary {
  energyKwh: number
  cost: number
  runtimeMinutes: number
  peakCost: number
  flatCost: number
  valleyCost: number
}

export interface CostDaily {
  date: string
  energyKwh: number
  cost: number
  runtimeMinutes: number
  peakCost: number
  flatCost: number
  valleyCost: number
}

export interface ElectricityCost {
  pondId: number
  pondName: string
  powerKw: number
  /** 当前增氧档位（1-4） */
  gear?: number
  pondTime: string
  aeratorOn: boolean
  currentPeriodType: string
  currentPeriodDesc: string
  currentPrice: number
  today: CostSummary
  last7Days: CostSummary
  last30Days: CostSummary
  daily: CostDaily[]
}

/* ------------------------------------------------------------------ 告警 */
export interface Alert {
  id: number
  pondId: number
  pondName: string | null
  addressRegion: string | null
  addressCity: string | null
  addressCounty: string | null
  alertType: string
  alertTypeDesc: string
  level: string
  levelDesc: string
  status: string
  statusDesc: string
  message: string
  doValue: number
  pondTime: string
  ackTime: string | null
  ackBy: string | null
  createTime: string
}

/* ------------------------------------------------------------------ 日志 */
export interface OperationLog {
  id: number
  module: string
  moduleDesc: string
  action: string
  actionDesc: string
  detail: string
  operator: string
  pondTime: string | null
  createTime: string
}

export interface AeratorLog {
  id: number
  pondId: number
  action: string
  actionDesc: string
  triggerReason: string
  doValue: number
  pondTime: string
  operator: string | null
  createTime: string
}

/* ------------------------------------------------------------------ 设置 */
export interface SimSetting {
  id: number
  pondId: number
  safetyVetoEnabled: boolean
  stepSeconds: number
  sampleIntervalSec: number
  updateTime: string
}

export interface SettingPayload {
  safetyVetoEnabled: boolean
  stepSeconds: number
  sampleIntervalSec: number
}

/* -------------------------------------------------------------- 公告/申请 */
export interface Notice {
  id: number
  title: string
  content: string
  level: 'info' | 'warn'
  published: number
  publishBy: string
  publishTime: string
}

export interface PondApply {
  id: number
  pondId: number | null
  pondName: string | null
  ownerName: string | null
  applyType: 'create' | 'dispose' | string
  applyTypeDesc: string
  status: 'pending' | 'approved' | 'rejected' | string
  statusDesc: string
  reason: string | null
  applyBy: string
  applyTime: string
  reviewBy: string | null
  reviewTime: string | null
  reviewNote: string | null
  addressRegion: string | null
  addressCity: string | null
  addressCounty: string | null
  areaMu: number | null
  species: string | null
  cultureMode: string | null
  lifecycle: string | null
}

/** 建塘/改参共用的水体参数 + 档案字段（后端 PondConfigUpdateDTO） */
export interface PondConfigPayload {
  pondName: string
  temperatureMode: string
  baseTemperature: number
  dailyAmplitude: number
  doMin: number
  doMax: number
  produceCoefficient: number
  consumeCoefficient: number
  aeratorRate: number
  aeratorPowerKw: number
  addressRegion?: string | null
  addressDetail?: string | null
  areaMu?: number | null
  avgDepth?: number | null
  cultureMode?: string | null
  waterSource?: string | null
  manager?: string | null
  species?: string | null
  frySource?: string | null
  fryCount?: number | null
  stockingDate?: string | null
  status?: string | null
}

/** 建塘申请在配置之上多一个申请说明（后端 PondApplyDTO 继承 PondConfigUpdateDTO） */
export interface PondApplyPayload extends PondConfigPayload {
  reason?: string
}

/* ------------------------------------------------------------------ 管理端 */
export interface AdminStats {
  pondTotal: number
  userTotal: number
  pending: number
  pondActive: number
  pondClosed: number
  pondArea: number
}

export interface AdminUser {
  id: number
  username: string
  displayName: string
  role: UserRole
  enabled: number
  pondCount: number
  verified: boolean
  verifiedAt: string | null
  realName: string | null
  phoneMasked: string | null
  demo: boolean
  city: string | null
  county: string | null
  region: string | null
}

export interface AdminSettings {
  registrationEnabled: boolean
  retentionDays: string
}

export interface AdminPond {
  id: number
  pondName: string
  ownerName: string | null
  species: string | null
  addressRegion: string | null
  addressCity: string | null
  addressCounty: string | null
  addressDetail: string | null
  areaMu: number | null
  cultureMode: string | null
  status: string | null
  lifecycle: string | null
}

/* ------------------------------------------------------------------ AI */
export interface AgentStatus {
  enabled: boolean
  configured: boolean
  provider: string
  model: string
}

export interface AgentChatMessage {
  role: 'user' | 'assistant' | 'system'
  content: string
}

export interface AgentPendingAction {
  actionId: string
  tool: string
  summary: string
  arguments: Record<string, unknown>
}


/* ------------------------------------------------------------------ 实名 */
/** 个人信息（身份证/手机号已脱敏） */
export interface UserProfile {
  id: number
  username: string
  displayName: string
  role: string
  realName: string | null
  idCardMasked: string | null
  phoneMasked: string | null
  verifiedAt: string | null
  verified: boolean
  demo: boolean
}


/* ------------------------------------------------------------------ 天气 */
export interface WeatherDay {
  date: string
  week: string
  text: string
  icon: string
  max: number
  min: number
}

export interface Weather {
  city: string
  text: string
  icon: string
  temperature: number
  feelsLike: number
  humidity: number
  windSpeed: number
  windDir: string
  /** api = 在线天气服务；local = 在线取不到时的本地兜底 */
  source: 'api' | 'local'
  updatedAt: string
  daily: WeatherDay[]
}

/** 管理端塘口详情：档案 + 运行状态 + 最近告警 */
export interface AdminPondDetail {
  id: number
  pondName: string
  ownerName: string | null
  ownerUsername: string | null
  addressRegion: string | null
  addressDetail: string | null
  areaMu: number | null
  avgDepth: number | null
  cultureMode: string | null
  waterSource: string | null
  species: string | null
  fryCount: number | null
  stockingDate: string | null
  manager: string | null
  lifecycle: string | null
  status: string | null
  runtime: {
    doValue: number
    ph: number
    temperature: number
    aeratorOn: boolean
  } | null
  alerts: Alert[]
}

/* ------------------------------------------------------------------ 换水处置 */
export interface WaterMetrics {
  doValue: number
  ph: number
  ammonia: number
  temperature: number
}

export interface WaterActionVO {
  pondId: number
  percent: number
  before: WaterMetrics
  after: WaterMetrics
}

/* ------------------------------------------------------------------ 视觉识别 */
export interface DetectionBox {
  x: number
  y: number
  width: number
  height: number
  confidence: number
  label: string
  staff: boolean
}

export interface IntrusionResult {
  intrusion: boolean
  personCount: number
  detections: DetectionBox[]
  imageWidth: number
  imageHeight: number
  elapsedMs: number
  model: string
  alertState: 'none' | 'confirming' | 'raised' | 'cooldown'
}

export interface VisionStreamStatus {
  running: boolean
  message: string
  image: string | null
  imageWidth: number
  imageHeight: number
  detections: DetectionBox[]
  personCount: number
  staffCount: number
  intruderCount: number
  drowningRisk: boolean
  intrusionAlert: boolean
  drowningAlert: boolean
  updatedAt: number
  model: string
  elapsedMs: number
}

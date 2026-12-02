# 智慧鱼塘 · 后端模块文档（MOD v1.0）

> 系统代号：AquaGuard　｜　文档用途：模块边界 + 数据模型 + 接口契约 + 算法口径 + 运维配置
> 读者：① 后端开发（二次开发/交接）② 前端对接（接口契约）③ 答辩材料撰写人
>
> **怎么用这份文档**：第 1–2 章看架构与分层，**第 3 章是数据模型（改动前必看）**，第 4 章是逐模块职责，**第 5 章是全量接口清单（前端对接直接查）**，第 6 章是算法与公式（答辩问"模型怎么来的"就翻这里），第 7–9 章是运行时、权限与配置，**第 10 章如实标注实现到什么程度，第 11 章是已知问题**。
>
> 本文档所有数值均与源码/数据库核对，未做估算。核对时间：2026-12-02。

---

## 0. 版本与范围

| 项 | 值 |
|---|---|
| 工程路径 | `fished/backend`（前后端分离后的后端根目录） |
| 构建方式 | Maven（`mvnw spring-boot:run`），产物 `fished-0.0.1-SNAPSHOT.jar` |
| 服务端口 | `8080` |
| 数据库 | MySQL 8，库名 `fishpond` |
| 接口总数 | 64 个（分属 15 个 Controller） |
| 数据表 | 12 张（`schema.sql` 已全部声明，空库可直接建出） |
| 代码规模 | 179 个 Java 源文件 + 20 个测试文件 |

| 版本 | 范围 | 状态 |
|---|---|---|
| v0.9（上一版） | 多塘管理、实时监测、增氧策略、电价核算、告警、历史、大屏、平台管理 | 已实现 |
| **v1.0（本文档）** | 在 v0.9 基础上：增氧功率档位（1–4 档）、AI 助手（DeepSeek 工具调用）、实名认证、删除审批、历史回填、地区拆分 | 已实现 |
| v2.0（规划） | 真实设备接入、视频、多通道告警、成本收益、尾水监测 | 未实现 |

> ⚠️ **现状必须清楚**：数据源仍是**仿真内核**，没有接真实传感器；告警只有站内记录，没有短信/电话；电价只做展示与核算，不做自动排程优化。答辩按"已实现 / 部分实现 / 规划"三档表述。

---

## 1. 技术栈与运行形态

### 1.1 技术栈

| 层 | 选型 | 版本 | 用途 |
|---|---|---|---|
| 语言 | Java | 17 | — |
| 框架 | Spring Boot | 3.5.14 | Web / 依赖注入 / 定时任务 |
| Web | spring-boot-starter-web | 3.5.14 | REST + SSE |
| 参数校验 | spring-boot-starter-validation | 3.5.14 | `@Valid` + `@Pattern` |
| ORM | MyBatis-Plus | 3.5.16 | `BaseMapper` + `LambdaQueryWrapper` |
| 数据库驱动 | mysql-connector-j | 9.7.0 | — |
| 连接池 | HikariCP | 6.3.3 | 随 starter-jdbc 引入 |
| 简化代码 | Lombok | 1.18.46 | `@Data` / `@Slf4j` |
| 接口文档 | Knife4j（springdoc） | 4.5.0 / 2.3.0 | `/doc.html` |
| 测试 | spring-boot-starter-test | 3.5.14 | JUnit 5 |

### 1.2 运行形态（前后端分离）

```
浏览器 ──► Vite Dev Server :5173 ──(proxy /api)──► Spring Boot :8080 ──► MySQL :3306
           （前端静态资源）                        （仅提供 /api/**）
```

**关键约定**：

- 后端**不托管前端静态资源**，`WebConfig` 只拦截 `/api/**`，不再做 SPA 转发。
- 会话用 **HttpSession**（非 JWT），Cookie 名 `AQUAGUARD_SESSION`，超时 2 小时，`HttpOnly` + `SameSite=Lax`。
- 前端不感知"仿真/真实"，只通过数据源标识徽标区分（当前恒为仿真）。

---

## 2. 代码分层与包结构

### 2.1 包结构（按文件数降序）

| 包 | 文件数 | 职责 |
|---|---|---|
| `service` / `service.impl` | 30 | 业务逻辑与事务边界 |
| `agent` | 25 | AI 助手（LLM 客户端 / 工具 / 会话 / 待确认动作） |
| `sim` | 22 | 仿真内核（物理模型 / 引擎 / 预测 / 守卫 / 调度） |
| `common` | 21 | 统一响应、异常、枚举、用户上下文、密码散列 |
| `vo` | 17 | 出参对象 |
| `dto` | 17 | 入参对象（含校验注解） |
| `controller` | 15 | REST 入口，只做参数转换与权限前置 |
| `mapper` | 12 | MyBatis-Plus Mapper 接口（无 XML） |
| `entity` | 12 | 表映射实体 |
| `config` | 6 | 拦截器、MyBatis、跨域、初始化、MetaObject |
| `listener` | 1 | 仿真事件监听（告警落库、增氧日志） |

### 2.2 分层调用规则（强约束）

```
Controller  →  Service(+Impl)  →  Mapper  →  MySQL
     ↓              ↓
   DTO/VO       entity / sim 引擎
```

| 规则 | 说明 |
|---|---|
| Controller 不写业务 | 只做 `@Valid` 校验、`UserContext` 取值、调 service、包 `Result` |
| 跨用户访问必须过 `PondAccessService` | 任何"按塘口"的操作先 `requireVisible/requireOwner/requireAdmin` |
| 金额与电量用 `BigDecimal` | `RoundingMode.HALF_UP`；`String.format` 带 `Locale.ROOT` |
| 定时任务双层 try-catch | 整体包一层 + 每塘再包一层，单塘异常不影响全局 |
| 提示语面向用户 | 抛 `BusinessException("中文提示")`，由 `GlobalExceptionHandler` 统一转 `Result` |

---

## 3. 数据模型

### 3.1 表清单（12 张，含实际行数）

| 表 | 说明 | 约行数 | 主键 |
|---|---|---|---|
| `pond_config` | 塘口主档（含水体参数与档案） | 23 | `id` |
| `sim_setting` | 每塘仿真设置（步长、采样、安全否决） | 23 | `id` |
| `aerator_strategy` | 每塘增氧策略（阈值/模式） | 23 | `id` |
| `alert` | 告警记录 | 315 | `id` |
| `aerator_log` | 增氧机开关动作日志 | 167 | `id` |
| `do_sample` | 溶氧/水温/pH/氨氮采样（降采样落库） | 129 961 | `id` |
| `electricity_price` | 分时电价时段 | 7 | `id` |
| `pond_apply` | 建塘/弃置/删除审批单 | 8 | `id` |
| `operation_log` | 人的操作审计 | 113 | `id` |
| `sys_user` | 账号与实名信息 | 10 | `id` |
| `sys_config` | 平台级键值配置 | 2 | `id` |
| `sys_notice` | 公告 | 2 | `id` |

### 3.2 核心表字段

**`pond_config`（塘口主档，一塘一行）**

| 字段 | 类型 | 说明 |
|---|---|---|
| `pond_name` | varchar(64) | 塘名 |
| `temperature_mode` | varchar(16) | `diurnal`（昼夜）/`fixed`（恒定） |
| `base_temperature` | decimal(5,2) | 基准水温 ℃ |
| `daily_amplitude` | decimal(5,2) | 昼夜温差幅度 ℃ |
| `do_min` / `do_max` | decimal(5,2) | 溶氧参数区间（模型标定用） |
| `produce_coefficient` | decimal(6,3) | 产氧系数 |
| `consume_coefficient` | decimal(6,3) | 耗氧系数 |
| `aerator_rate` | decimal(6,3) | 增氧机产氧速率（额定档） |
| `aerator_power_kw` | decimal(6,2) | 增氧机额定功率 kW（电费核算用） |
| `address_region` / `address_city` / `address_county` | varchar | 省 / 市 / 县（2026-12 拆分为三列） |
| `address_detail` | varchar(128) | 详细地址 |
| `area_mu` | decimal(8,2) | 水面面积（亩） |
| `avg_depth` | decimal(5,2) | 平均水深（米） |
| `culture_mode` / `water_source` | varchar | 养殖模式 / 水源 |
| `species` / `fry_source` / `fry_count` / `stocking_date` | — | 品种 / 苗种来源 / 放养数量 / 放养日期 |
| `manager` | varchar(32) | 责任人 |
| `owner_id` | bigint | 归属养殖户（权限过滤依据） |
| `lifecycle` | varchar(16) | `draft`/`active`/`dispose_pending`/`closed` |
| `is_deleted` | tinyint | 逻辑删除 |

**`sim_setting`（每塘仿真参数）**

| 字段 | 说明 |
|---|---|
| `step_seconds` | 计算步长（秒）。**当前全库为 1**，即每秒推进 1 秒真实时间 |
| `sample_interval_sec` | 采样间隔（秒），当前 60 |
| `safety_veto_enabled` | 安全否决开关（溶氧跌破安全下限强制开机） |

**`do_sample`（历史采样，系统里最大的表）**

| 字段 | 说明 |
|---|---|
| `pond_time` | 鱼塘时间（**查询与保留策略的时间轴**） |
| `do_value` / `temperature` / `ph_value` / `ammonia` | 四项指标采样值 |
| `aerator_on` | 采样时刻增氧机是否运行 |

> `do_sample` 无 `update_time`/`is_deleted`：它是只增表，按时间窗口清理（见 7.2）。

### 3.3 表间关系

```
sys_user(1) ──owner_id──► pond_config(N)
pond_config(1) ─1:1─► sim_setting
pond_config(1) ─1:1─► aerator_strategy
pond_config(1) ─1:N─► do_sample / alert / aerator_log / electricity_price / pond_apply
sys_user(1) ──operator/apply_by/review_by──► operation_log / pond_apply（字符串关联，无外键）
```

> **无数据库外键约束**，全靠应用层保证。删除塘口时由 `PondManager.deletePond` 级联清理 7 张从表（含 `do_sample`），这是高风险操作，已限制为管理员。

---

## 4. 模块职责

### 4.1 `sim` 仿真内核（核心，22 个文件）

| 类 | 职责 |
|---|---|
| `Physics` | 纯静态公式：饱和溶氧、昼夜水温、光照因子、溶氧推进一步、pH/氨氮演化 |
| `SimParams` | 水体参数 record（含默认值） |
| `StrategyParams` | 策略参数 record（**构造器内做合法性校验**） |
| `SimulationEngine` | 单塘引擎：`tick()` 推进一步、预测、暂停/继续/档位/调时、换水/调水 |
| `PondState` | 单塘可变状态（溶氧、水温、pH、氨氮、时间、档位、开关） |
| `PondManager` | 多塘引擎注册表：启动建引擎、回填历史、增删塘、按 id 取引擎 |
| `DoRingBuffer` | 内存环形缓冲（容量 2000 点），按采样间隔去重 |
| `DoPredictor` | 无噪声前推 N 分钟（步长 1 分钟） |
| `AeratorDecider` | 增氧决策（优先级见 6.4） |
| `PhGuard` / `TemperatureGuard` | pH / 水温的区间判定与告警滞后 |
| `SimulationScheduler` | `@Scheduled(fixedRate=1000)` 每秒驱动全塘 tick |
| `PersistenceScheduler` | 每 60 秒把新采样降采样落库（带落库水位，防重复/防重置错乱） |
| `HistoryRetentionScheduler` | 每日 03:40 清理超过保留期（31 天）的采样 |

### 4.2 塘口与生命周期

- 状态机：`draft`（审核中）→ `active`（在养）→ `dispose_pending`（弃置审核中）→ `closed`（已弃置）。
- **只有 `active` 才允许操作**：`PondLifecycleEnum.isRunnable()` 是唯一判据，改参数/开关机/暂停都先校验。
- 删除塘口有两条路径：
  1. 管理员直连 `DELETE /api/ponds/{id}`（物理级联删除，需 `requireAdmin`）
  2. 养殖户 `POST /api/pond-applies/delete/{pondId}` → 生成 `delete` 审批单 → 管理员通过后才真删

### 4.3 认证与权限（`auth` + `config`）

| 环节 | 实现 |
|---|---|
| 登录 | `POST /api/auth/login`，`portal` 校验角色与入口匹配（`admin`/`farmer`） |
| 会话 | `HttpSession`，key `AuthController.SESSION_USER`，存 `LoginVO` |
| 密码 | PBKDF2 + 随机 salt（`PasswordHasher`），常量时间比较 |
| 拦截 | `AuthInterceptor` 拦 `/api/**`，放行 `login`/`register`/`ping` |
| 实名门槛 | 已登录但 `verified_at` 为空 → 除认证相关接口外一律 403「请先完成实名认证」 |
| 数据隔离 | `PondAccessService`：`visiblePondIds()` 管理员全量、养殖户按 `owner_id` |
| 角色 | `admin`（平台）/ `farmer`（养殖户），无第三角色 |

### 4.4 增氧策略与档位

- 模式：`auto`（自动阈值）/ `manual`（手动）。
- 参数校验（`StrategyParams` 构造器）：`off > on`、`safetyFloor ≤ on`、`predictMinutes ≥ 0`，否则抛中文异常。
- 档位：`SimulationEngine.MAX_GEAR = 4`，`speed` 字段语义从"倍速"改为**增氧功率档位**，实际功率 = 额定功率 × 档位。
- 位置语义：档位**只影响产氧速率与耗电**，不再影响仿真推进速度（时间恒按 `step_seconds` 推进）。

### 4.5 电价与电费（`electricity`）

- 分时电价按塘配置，默认 7 段（见 6.5），必须完整覆盖 0–24 点且有校验。
- 电费核算 `ElectricityCostServiceImpl`：
  - `effectivePowerKw = aeratorPowerKw × gear`
  - 按增氧日志的时间区间切分到各电价时段，`energy = power × hours`，`cost = energy × price`
  - 汇总 `today` / `last7Days` / `last30Days` + 近 30 天逐日 `daily`
- **只做核算与展示，不做自动排程优化**（不会自动把增氧挪到谷段）。

### 4.6 告警（`alert`）

| 类型 | code | 触发条件 |
|---|---|---|
| 溶氧跌破安全下限 | `do_safety_floor` | 当前溶氧 < `safetyFloor` |
| 溶氧低于开机阈值 | `do_on_threshold` | 当前溶氧 < `onThreshold` |
| 水温高于上限 | `temperature_high` | > 32 ℃ |
| 水温低于下限 | `temperature_low` | < 18 ℃ |

- 级别：`info` 提示 / `warn` 警告 / `urgent` 紧急。
- 状态：`pending` 待确认 / `acked` 已确认（带确认人与时间）。
- 带**滞后恢复**：温度恢复走 `TemperatureGuard` 的滞回判定，避免抖动刷屏。
- **只有站内**，无短信/电话/微信推送。

### 4.7 历史与指标（`history`）

- `GET /api/history/series`：按时间窗口查 `do_sample`，由 `HistoryAggregator` 降采样到**约 480 点**，桶宽从 `1,2,5,10,...,1440` 分钟里自适应选。
- `GET /api/history/export`：CSV 导出，同样过权限与降采样。
- 保留期 31 天（`app.history.retention-days`），页面可查看范围与之对齐。

### 4.8 审批（`pond-applies`）

| 类型 | 含义 | 通过后动作 | 驳回后动作 |
|---|---|---|---|
| `create` | 建塘申请 | `activate()` 启动引擎 | 置 `rejected` |
| `dispose` | 弃置申请 | `deactivate()` 停引擎、置 `closed` | 恢复 `active` |
| `delete` | 删除申请 | `deletePond()` 物理删除 | 恢复 `active` |

- 同一塘口**同时只允许一张待审单**（提交前查 pending 数量）。
- 驳回必须填意见。

### 4.9 AI 助手（`agent`，25 个文件）

| 组件 | 职责 |
|---|---|
| `DeepSeekLlmClient` | 调 DeepSeek `/chat/completions`，支持流式 |
| `DeepSeekStreamParser` | 解析 SSE 增量 |
| `AgentService` | 多轮工具调用循环（最多 6 轮、每轮最多 4 个工具） |
| `ToolRegistry` | 工具注册（重名即启动失败） |
| `ReadTools`（15 个） | 只读工具，见下表 |
| `WriteTools`（6 个） | 写操作工具，**一律走待确认** |
| `PendingActionStore` | 待确认动作存储（TTL 300 秒，内存） |
| `ConversationStore` | 会话历史（最多 30 条） |
| `SystemPrompt` | 系统提示词（数据纪律 / 工具使用 / 安全纪律 / 注入防护） |

**只读工具（15）**：`get_current_time`、`list_ponds`、`get_pond_realtime`、`measure_ph`、`get_pond_history`、`query_pond_history`、`compare_ponds`、`list_alerts`、`list_aerator_logs`、`get_aerator_strategy`、`get_pond_settings`、`get_pond_config`、`get_electricity`、`predict_do`、`get_pond_report`

**写工具（6）**：`set_manual_aerator`、`update_aerator_strategy`、`pause_pond`、`resume_pond`、`exchange_water`、`adjust_water`

**关键设计**：

- 写工具调用**不立即执行**，生成"待确认操作"，前端点确认后才落地（`POST /api/agent/confirm`）。
- `exchange_water` 比例限 10%–50%；`adjust_water` 目标 pH 限 6.5–8.5。
- `get_pond_report` 是聚合工具：一次返回实时值、阈值、最近告警、电价，避免模型反复调工具（更稳、更省 token）。
- API Key 从环境变量 `DEEPSEEK_API_KEY` 读取，**代码与配置文件不留明文**；未配置时 `status().configured=false`，前端显示"未就绪"。

### 4.10 平台管理（`admin`）

覆盖统计、用户、塘口清册、审批、公告、告警总览、操作日志、平台设置；支持按关键字 / 城市 / 县区筛选与分页。
所有接口内部先 `requireAdmin`。

---

## 5. 接口契约（64 个）

> 统一返回 `Result<T>`：`{ code, message, data, timestamp }`，`code=200` 为成功。
> 除 `login/register/ping` 外均需会话；未实名用户除认证接口外返回 403。

### 5.1 认证 `/api/auth`（8）

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/login` | 登录（`username`/`password`/`portal`） |
| POST | `/register` | 注册即登录（受 `registration-enabled` 开关控制） |
| GET | `/me` | 当前会话用户（含 `verified`） |
| PUT | `/account` | 改密码 / 改用户名 |
| DELETE | `/account` | 注销账号（需密码） |
| POST | `/verify` | 实名认证（姓名/身份证/手机号） |
| GET | `/profile` | 个人信息（身份证与手机号脱敏） |
| POST | `/logout` | 退出 |

### 5.2 塘口 `/api/ponds`、`/api/pond`、`/api/setting`（8）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/ponds` | 塘口列表（养殖户仅自己，在养优先） |
| POST | `/api/ponds` | 新建塘口（管理员） |
| DELETE | `/api/ponds/{pondId}` | 物理删除（管理员，级联 7 张从表） |
| GET | `/api/pond/config` | 塘口档案 + 水体参数 |
| PUT | `/api/pond/config` | 更新档案 + 水体参数（在养才允许） |
| GET | `/api/setting` | 仿真设置（步长/采样/安全否决） |
| PUT | `/api/setting` | 更新仿真设置（重建引擎） |
| POST | `/api/setting/reset` | 重置采集（清缓存，保留历史采样） |

### 5.3 监测 `/api/monitor`（4）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/realtime` | 实时快照 + 内存历史 + 预测（`historyLimit` 默认 60，上限 2000） |
| GET | `/history` | 内存历史点 |
| GET | `/buffer` | 缓冲区点数 |
| GET | `/compare` | 多塘并列对比 |

### 5.4 增氧 `/api/aerator`、`/api/clock`（7）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/aerator/strategy` | 读策略 |
| PUT | `/api/aerator/strategy` | 改策略（部分字段即可） |
| POST | `/api/aerator/manual` | 手动开/关机 |
| POST | `/api/clock/pause` | 暂停推进 |
| POST | `/api/clock/resume` | 继续推进 |
| POST | `/api/clock/speed` | 设增氧档位（1–4） |
| POST | `/api/clock/time` | 调鱼塘时间（演示用，前端已隐藏） |

### 5.5 电价 `/api/electricity`（3）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/electricity` | 电价配置 + 当前时段 |
| PUT | `/api/electricity` | 保存时段（校验覆盖 0–24 点） |
| GET | `/api/electricity/cost` | 电费统计（今日/7 天/30 天 + 30 天明细） |

### 5.6 历史 `/api/history`、告警 `/api/alert`、日志 `/api/log`（6）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/history/series` | 历史序列（降采样） |
| GET | `/api/history/export` | CSV 导出 |
| GET | `/api/alert/list` | 告警分页（级别/状态/塘口） |
| PUT | `/api/alert/ack/{id}` | 确认告警 |
| GET | `/api/log/operation` | 操作日志（非管理员只看自己） |
| GET | `/api/log/aerator` | 增氧动作日志 |

### 5.7 审批 `/api/pond-applies`（9）

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/pond-applies` | 提交建塘申请 |
| POST | `/dispose/{pondId}` | 提交弃置申请 |
| POST | `/delete/{pondId}` | 提交删除申请 |
| GET | `/latest` | 某塘最近一次申请（显示驳回原因） |
| GET | `/mine` | 我提交过的申请 |
| GET | `/page` | 管理端分页（状态/类型/关键字/城市/县区） |
| GET | `/pending-count` | 待审数量 |
| POST | `/{id}/approve` | 通过（管理员） |
| POST | `/{id}/reject` | 驳回（管理员，必填意见） |

### 5.8 平台管理 `/api/admin`（16）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/stats` | 平台统计 |
| GET | `/users` | 用户分页（关键字/角色/状态/城市/县区） |
| GET | `/users/{id}` | 用户详情 |
| POST | `/users/{id}/toggle` | 启用/停用 |
| GET | `/ponds` | 塘口清册（分页 + 地区） |
| GET | `/ponds/{id}` | 塘口详情 |
| GET | `/applies` 等 | 见 5.7（审批接口在 `/pond-applies`） |
| GET | `/alerts` | 全平台告警（分页 + 地区） |
| POST | `/alerts/{id}/ack` | 确认告警 |
| GET | `/logs` | 全平台操作日志（分页 + 模块/动作/操作人） |
| GET | `/settings` | 平台配置 |
| PUT | `/settings` | 更新平台配置 |
| GET | `/notices` | 公告列表 |
| POST | `/notices` | 发布公告 |
| PUT | `/notices/{id}` | 编辑公告 |
| POST | `/notices/{id}/toggle` | 上下线 |
| DELETE | `/notices/{id}` | 删除公告 |

### 5.9 AI 助手 `/api/agent`（6）与其他（4）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/agent/status` | 是否可用（`enabled`/`configured`） |
| GET | `/api/agent/history` | 会话历史 |
| POST | `/api/agent/reset` | 重置会话 |
| POST | `/api/agent/chat` | **SSE 流式**对话 |
| POST | `/api/agent/confirm` | 确认待执行动作（SSE） |
| POST | `/api/agent/reject` | 放弃待执行动作 |
| GET | `/api/notices/active` | 当前有效公告 |
| GET | `/api/ping` | 健康检查 |
| GET | `/api/db-check` | 数据库连通性 |

**SSE 事件格式**（`text/event-stream`）：

```
event:text    data:{"text":"增量片段"}
event:tool    data:{"name":"get_electricity","label":"查询电价","status":"start"}
event:tool    data:{"name":"...","status":"done","ok":true,"summary":"..."}
event:pending_action  data:{actionId,tool,summary,arguments}
event:done    data:{"reason":"end_turn"}
event:error   data:{"message":"..."}
```

> 前端解析要点：取 `data.text` 拼增量；`pending_action` 渲染确认卡片；`done` 收尾。

---

## 6. 关键算法与公式

> 这一章是答辩被问"模型哪来的"时的答案。全部来自 `Physics` / `DoPredictor` / `AeratorDecider` / `ElectricityCostCalculator`。

### 6.1 饱和溶氧（温度函数，三次拟合）

```
DO_sat(T) = 14.652 − 0.41022·T + 0.007991·T² − 0.000077774·T³
```

T 为水温 ℃，结果单位 mg/L。25 ℃ 时约 8.26 mg/L。

### 6.2 水温（昼夜正弦）

```
T(t) = baseTemperature + dailyAmplitude · cos(2π·(h − 15) / 24)
```

`h` 为小时（含小数），15 点为最高温，符合池塘实测规律。`fixed` 模式下直接返回基准温度。

### 6.3 溶氧演化（核心微分步进）

```
deficit   = max(0, 1 − DO / DO_sat)
produce   = produceCoefficient · daylightFactor · deficit        // 藻类光合产氧
consume   = consumeCoefficient · Q10^((T−20)/10)                 // 呼吸/耗氧，温度越高越快
aeration  = aeratorOn ? aeratorRate · deficit · gear : 0          // 增氧，档位放大
escape    = 0.5 · max(0, DO − DO_sat)                             // 过饱和逸出

DO_next   = DO + (produce + aeration − consume − escape) · Δt + noise
DO_next   = max(0, DO_next)
```

| 常量 | 值 | 含义 |
|---|---|---|
| `Q10` | 2.0 | 温度每升 10 ℃，耗氧速率翻倍 |
| 参考温度 | 20 ℃ | Q10 基准 |
| 逸出系数 | 0.5 | 过饱和时向空气逸出的速率 |
| 日出/日落 | 6:00 / 18:00 | 光照因子窗口 |
| 最高温时刻 | 15:00 | 水温正弦峰值 |
| 噪声 | `N(0, 0.02)` | 让曲线有真实抖动；预测时置 0 |
| 初始溶氧 | 6.0 mg/L | 新建引擎起点 |

**光照因子**：`daylightFactor = sin(π·(h−6)/12)`（6–18 点之间），区间外为 0。

### 6.4 增氧决策优先级（`AeratorDecider`）

```
1. 安全否决   safetyVeto 且 DO < safetyFloor          → 强制开机
2. 手动模式   mode=manual                             → 跟随 manualOn
3. 预测开机   predictMinutes>0 且 预测最低 < onThreshold → 提前开机
4. 阈值开机   DO < onThreshold                        → 开机
5. 阈值关机   DO > offThreshold                       → 关机
6. 其余                                               → 保持
```

**迟滞设计**：开机阈值 4.0、关机阈值 6.0（必须 `off > on`），中间 2.0 mg/L 的回差带避免增氧机反复启停。

### 6.5 分时电价默认配置

| 时段 | 时刻 | 电价（元/kWh） |
|---|---|---|
| 谷 | 0–7 | 0.30 |
| 平 | 7–10 | 0.70 |
| 峰 | 10–15 | 1.10 |
| 平 | 15–18 | 0.70 |
| 峰 | 18–21 | 1.10 |
| 平 | 21–23 | 0.70 |
| 谷 | 23–24 | 0.30 |

### 6.6 电费核算

```
effectivePowerKw = aeratorPowerKw × gear
energy(kWh)      = effectivePowerKw × 运行小时
cost(元)         = energy × 该时段电价
```

按增氧日志的开关区间切分到各时段，累加得 `peak/flat/valley` 三个分项与总额。金额 `BigDecimal` + `HALF_UP` 保留 2 位，电量保留 3 位。

### 6.7 溶氧预测（`DoPredictor`）

固定 **1 分钟**步长，**无噪声**（`noise=0`）、**档位固定为 1 档（额定）**、增氧机状态保持不变，向前推 N 分钟。因此预测是"若什么都不变"的基线走势，不是概率预测——给用户看时要说明这一点。

### 6.8 历史降采样（`HistoryAggregator`）

- 目标点数 **480**。
- 桶宽从 `{1,2,5,10,15,30,60,120,180,240,360,720,1440}` 分钟里选，使 `点数 ≤ 480`。
- 每桶内取均值（溶氧/水温/pH/氨氮）与"是否有增氧"标记。
- 目的：一个月的数据也能在几百毫秒内画出来，不拖垮前端。

---

## 7. 定时任务与数据流

### 7.1 三个调度器

| 任务 | 触发 | 做什么 |
|---|---|---|
| `SimulationScheduler` | `fixedRate = 1000ms` | 对每个在养塘 `tick()` 一次，发布仿真事件 |
| `PersistenceScheduler` | `fixedDelay = 60s`（启动后延迟 60s） | 把新增采样点降采样写入 `do_sample`，维护每塘落库水位 |
| `HistoryRetentionScheduler` | `cron = 0 40 3 * * *` | 删除早于 31 天的采样（以鱼塘时间为准） |

调度线程池 `spring.task.scheduling.pool.size = 3`。

### 7.2 一次 tick 的数据流

```
SimulationScheduler(1s)
   └─► PondManager.tickAll()
         └─► 每塘 SimulationEngine.tick()          [加锁]
               ├─ advance()      推进时间 + 算溶氧/水温/pH/氨氮
               ├─ checkAlerts()  生成告警事件（带滞后恢复）
               ├─ sample()       按 60s 间隔写入环形缓冲
               └─ 返回 List<SimEvent>
                     └─► Spring 事件总线
                           └─► SimulationEventListener
                                 ├─ 告警落库 alert
                                 └─ 增氧动作落库 aerator_log
```

### 7.3 启动时的历史回填

`PondManager.buildEngine()` 建完引擎后调用 `preloadHistory()`：

- 从 `do_sample` 取该塘最近 2000 条，按时间正序回填进内存环形缓冲。
- `minuteOffset` 用 `Duration.between(引擎起始时刻, pond_time).toMinutes()`，**历史点为负偏移**。
- 目的：服务重启后实时趋势图立刻有曲线，不用等新采样积累。
- 单个塘回填失败只记 warn，不影响启动。

---

## 8. 权限模型

| 能力 | admin | farmer（塘主） | farmer（非本塘） |
|---|---|---|---|
| 查看塘口列表 | 全部 | 自己名下 | 不可见 |
| 查看实时/历史/电费 | 全部 | 自己名下 | 403 |
| 开关增氧机 / 改策略 | 可 | 可 | 403 |
| 改塘口档案 | 可 | 可（在养时） | 403 |
| 提交建塘/弃置/删除申请 | — | 可 | — |
| 审批（通过/驳回） | 可 | — | — |
| 物理删除塘口 | 可 | — | — |
| 用户/公告/平台配置 | 可 | — | — |
| 操作日志 | 全部 | **只看自己的** | — |

**实现要点**：

- `PondAccessService.visiblePondIds()` 是唯一过滤入口，所有按塘查询必须先过它。
- 非管理员查操作日志时强制 `eq(operator, 当前用户名)`，防止看到他人操作。
- 电费默认塘口 = `visiblePondIds ∩ 有引擎的在养塘`，交集为空则抛「还没有可统计的鱼塘」，**不允许在服务端随便挑"第一个塘"当默认**。

---

## 9. 配置项（`application.properties`）

| 键 | 默认值 | 说明 |
|---|---|---|
| `server.port` | 8080 | 服务端口 |
| `spring.datasource.url` | `jdbc:mysql://localhost:3306/fishpond` | 库地址 |
| `spring.datasource.username/password` | root / 123456 | **演示环境明文，上线须改** |
| `spring.task.scheduling.pool.size` | 3 | 调度线程数 |
| `server.servlet.session.timeout` | 2h | 会话超时 |
| `server.servlet.session.cookie.name` | AQUAGUARD_SESSION | 会话 Cookie 名 |
| `app.auth.default-username/password` | admin / 123456 | 首次启动管理员 |
| `app.auth.registration-enabled` | true | 是否开放注册 |
| `app.history.retention-days` | 31 | 采样保留天数 |
| `app.agent.enabled` | true | 助手总开关 |
| `app.agent.base-url` | `https://api.deepseek.com` | LLM 地址 |
| `app.agent.api-key` | `${DEEPSEEK_API_KEY:}` | **环境变量注入，默认空** |
| `app.agent.model` | `deepseek-chat` | 模型名 |
| `app.agent.max-tool-rounds` | 6 | 单次对话最多工具轮次 |
| `app.agent.max-tools-per-round` | 4 | 每轮最多工具数 |
| `app.agent.max-history-messages` | 30 | 携带的历史消息上限 |
| `app.agent.request-timeout-seconds` | 120 | LLM 请求超时 |
| `app.agent.pending-action-ttl-seconds` | 300 | 待确认动作有效期 |
| `app.agent.max-tokens` | 1200 | 回复 token 上限 |
| `app.agent.temperature` | 0.3 | 采样温度（求稳） |

> 启用 AI 助手：先设环境变量 `DEEPSEEK_API_KEY=sk-xxx` 再启动；未设置时 `/api/agent/status` 返回 `configured=false`，前端显示"未就绪"。

---

## 10. 现状核对（如实）

| 模块 | 状态 | 说明 |
|---|---|---|
| 多塘管理与生命周期 | ✅ 完整 | 含建塘/弃置/删除三类审批 |
| 实时监测四指标 | ✅ 完整 | **数据源为仿真内核，非真实传感器** |
| 增氧策略（阈值+预测+安全否决+手动） | ✅ 完整 | 迟滞 + 安全否决优先 |
| 增氧功率档位 1–4 | ✅ 完整 | 影响产氧与电费，不影响时间推进 |
| 分时电价与电费核算 | ✅ 完整 | 今日/7 天/30 天 + 逐日明细 |
| 告警中心 | ◐ 部分 | 有分级/确认/滞后恢复；**无短信/电话/微信** |
| 历史与指标分析 | ✅ 完整 | 降采样 480 点 + CSV 导出 |
| 实名认证与个人信息 | ✅ 完整 | PBKDF2 + 脱敏 + 未实名拦截 |
| 删除塘口审批 | ✅ 完整 | `delete` 申请类型 |
| 历史数据回填（重启不空图） | ✅ 完整 | 启动回填最近 2000 点 |
| AI 助手 | ◐ 部分 | 后端完整（15 读 + 6 写 + SSE）；**需自行配 API Key**；演示环境未配则不可用 |
| 真实设备接入 | ⛔ 未实现 | 无 MQTT/网关/传感器协议 |
| 视频监控 | ⛔ 未实现 | — |
| 成本收益 / 尾水 / 溯源 / 小程序 | ⛔ 未实现 | v2.0 规划 |
| 电价自动排程优化 | ⛔ 未实现 | 只核算与展示，不自动挪峰避谷 |
| pH/水温参与增氧决策 | ⛔ 不参与 | 仅辅助展示与告警，决策只看溶氧（**有意为之**） |

---

## 11. 已知问题与改进建议

### 11.1 数据库 DDL 不完整（建议优先处理）

`schema.sql` 只有 5 张表的 `CREATE TABLE`（`sys_user`、`pond_apply`、`do_sample`、`sys_config`、`sys_notice`），其余 7 张（`pond_config`、`sim_setting`、`aerator_strategy`、`alert`、`aerator_log`、`electricity_price`、`operation_log`）**只在运行库里存在**，schema 里没有建表语句。

影响：换机器/新环境部署会因缺表启动失败；答辩若被要求"从零部署"会翻车。

建议：把 7 张表的建表语句补齐进 `schema.sql`（按当前库的 `SHOW CREATE TABLE` 导出，字段与索引保持一致），并在 CI 里加一次"空库启动"验证。

### 11.2 前端有一段指向不存在接口的代码

`frontend/src/api/admin.ts` 里定义了 `demoGenerate` / `demoClean`（`/api/admin/users/demo-generate`、`/api/admin/users/demo`），但**后端没有这两个接口**（只有 `sys_user.is_demo` 字段）。目前前端没有任何页面调用，属于死代码。

建议：要么补后端接口（批量生成/清理演示账号），要么删掉这两个方法，避免后续有人误用 404。

### 11.3 数据库账号密码明文

`application.properties` 里 `root/123456` 明文。演示可接受，但提交仓库/截图时注意；上线应改为环境变量 + 独立低权限账号。

### 11.4 待确认动作存内存

`PendingActionStore` 是内存 Map，服务重启后待确认动作丢失（TTL 5 分钟本来也短）。单机演示没问题，多实例部署会失效。若将来扩容，需换 Redis。

### 11.5 仿真与真实时间的取舍

`step_seconds = 1` 意味着"当前时刻 = 真实时间"，但历史数据只能按真实速度积累（一天才有一天的量）。演示"一个月趋势"依赖此前批量灌入的历史采样。这是"真实感"与"数据丰富度"的固有矛盾，答辩时应主动说明，而不是等评委问。

### 11.6 建议补充的单元测试

现有 19 个测试文件，覆盖 `Physics`、`HistoryAggregator`、`ElectricityCostCalculator` 等纯计算类。缺口在：
`StrategyParams` 校验边界、`AeratorDecider` 六条分支、`PondAccessService` 越权、审批状态机（提交→通过/驳回）。

---

## 附录 A：枚举字典

| 枚举 | 取值 |
|---|---|
| `PondLifecycleEnum` | `draft` 审核中 / `active` 在养 / `dispose_pending` 弃置审核中 / `closed` 已弃置 |
| `ApplyTypeEnum` | `create` 建塘 / `dispose` 弃置 / `delete` 删除 |
| `ApplyStatusEnum` | `pending` 待审核 / `approved` 已通过 / `rejected` 已驳回 |
| `AeratorModeEnum` | `auto` 自动 / `manual` 手动 |
| `AeratorActionEnum` | `on` 开机 / `off` 关机 |
| `AlertTypeEnum` | `do_safety_floor` / `do_on_threshold` / `temperature_high` / `temperature_low` |
| `AlertLevelEnum` | `info` 提示 / `warn` 警告 / `urgent` 紧急 |
| `AlertStatusEnum` | `pending` 待确认 / `acked` 已确认 |
| `ElectricityPeriodEnum` | `peak` 峰 / `flat` 平 / `valley` 谷 |
| `TemperatureModeEnum` | `diurnal` 昼夜 / `fixed` 恒定 |

## 附录 B：关键数值一览（改代码前对照）

| 项 | 值 | 出处 |
|---|---|---|
| 初始溶氧 | 6.0 mg/L | `SimulationEngine.INITIAL_DO` |
| 最大档位 | 4 | `SimulationEngine.MAX_GEAR` |
| 内存缓冲容量 | 2000 点 | `SimulationEngine.BUFFER_CAPACITY` |
| 噪声标准差 | 0.02 | `SimulationEngine.NOISE_SCALE` |
| 建表默认步长 | **60 秒**（即 60 倍速） | `sim_setting.step_seconds` 的 DDL 默认值 |
| 建表默认采样间隔 | **60 秒** | `sim_setting.sample_interval_sec` 的 DDL 默认值 |
| 真实时间配置 | 步长 1 + 采样 300 | 需手工 `UPDATE sim_setting` |
| 默认开机阈值 | 4.0 mg/L | `StrategyParams.defaults()` |
| 默认关机阈值 | 6.0 mg/L | `StrategyParams.defaults()` |
| 默认安全下限 | 2.5 mg/L | `StrategyParams.defaults()` |
| 水温适宜区间 | 18–32 ℃ | `TemperatureGuard` |
| pH 适宜区间 | 6.5–8.5 | `PhGuard` |
| 历史保留 | 31 天 | `app.history.retention-days` |
| 降采样目标点数 | 480 | `HistoryAggregator.TARGET_POINTS` |
| 换水比例范围 | 10%–50% | `WriteTools` |
| 调水目标 pH 范围 | 6.5–8.5 | `WriteTools` |
| Agent 待确认有效期 | 300 秒 | `app.agent.pending-action-ttl-seconds` |

## 附录 C：本地启动清单

```bash
# 1. 确保 MySQL 已建库（只建库，不用建表——后端启动会自己建 12 张表）
CREATE DATABASE fishpond DEFAULT CHARACTER SET utf8mb4;

# 2. 启动后端（自动建表、自动创建演示账号、自动建「一号塘」）
cd fished/backend
./mvnw spring-boot:run
# → http://localhost:8080/api/ping

# 3. 启动前端（必须另开一个终端，这个窗口不能关）
cd fished/frontend
npm install        # 仅首次
npm run dev
# → http://localhost:5173

# 4.（可选）启用 AI 助手
export DEEPSEEK_API_KEY=sk-xxxxx   # Windows: set DEEPSEEK_API_KEY=sk-xxxxx
# 然后重启后端
```

**首次启动会自动完成的事**（`AuthUserBootstrap` / `PondManager`）：

| 动作 | 说明 |
|---|---|
| 建 12 张表 | 由 `schema.sql` 幂等执行 |
| 建 `admin / 123456` | 平台管理员，无需实名 |
| 建 `farmer / 123456` | 演示养殖户，**已预置实名**（否则全站 403） |
| 建「一号塘」并归给 `farmer` | 否则养殖户登录后看到 0 口塘 |
| 回填最近 2000 条历史采样 | 重启后趋势图立即有曲线，且接着末点继续跑（不跳变） |

> 详细的数据初始化与常见"没数据"排查见 `backend/src/main/resources/demo/README.md`。

**两个端口的关系**：`5173` 只提供页面外壳，`8080` 只提供 `/api/**` 数据；缺任一个都无法正常使用（只开 5173 会看到登录页但登录报 502）。

---

*本文档与代码同步维护。改动以下内容时请同步更新本文档：表结构、接口签名、算法常量、默认阈值、配置键。*

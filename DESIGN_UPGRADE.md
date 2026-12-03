# 前端设计与启动说明

## 启动方式

| 脚本 | 用途 |
| --- | --- |
| `start-dev.bat` | 完整启动：检查 MySQL → 启动后端 jar（8080）→ 启动前端（5173）→ 打开浏览器 |
| `dev.bat` | 只启动前端，用于纯界面调试 |

两个脚本均为纯 ASCII 编码，避免中文 Windows 下 cmd 以 GBK 读取 UTF-8 批处理导致的乱码。

### 环境要求

- MySQL 8 运行在 `localhost:3306`（库名 `fishpond`）
- JDK 17+（已验证 21）
- Node.js 18+（已验证 24）

后端 jar 已存在于 `backend/target/`。如需重新构建：

```bat
cd backend
mvnw.cmd package -DskipTests
```

`mvnw.cmd` 是项目自带的 Maven Wrapper，无需单独安装 Maven。

### 账号

| 角色 | 账号 | 密码 |
| --- | --- | --- |
| 养殖户 | `farmer` | `123456` |
| 管理员 | `admin` | `123456` |

## 设计系统

全站**只有一套色板**：`frontend/src/styles/tokens.css`。

- 所有页面与组件只引用 CSS 变量，不写死颜色值。
- `theme-tech.css` 不再定义新色值，只把 `--tech-*` 映射到 tokens，供科技主题组件使用。
- 登录页（`login-v2.css`）刻意独立于该色板，保持原有视觉。

### 关键令牌

| 令牌 | 值 | 用途 |
| --- | --- | --- |
| `--bg` / `--bg-deep` | `#0b1a22` / `#07131a` | 页面底色 |
| `--surface` `--surface-2` `--surface-3` | `#102530` 起 | 卡片与浮层层次 |
| `--ink` / `--ink-2` / `--muted` | `#e6f5f6` / `#a9c9d0` / `#6f8f99` | 文字三级 |
| `--primary` / `--accent` | `#1fc8b4` / `#35e0c9` | 品牌主色 |
| `--success` `--warning` `--danger` `--info` | 高饱和语义色 | 数据状态 |
| `--chart-*` | 与语义色同源 | ECharts 配色 |

### 图表注意

ECharts 使用 canvas 渲染，**不识别 CSS 变量**。图表色值集中在 `frontend/src/plugins/echarts.ts` 的 `chartColors`，修改主题时需同步该文件。

## 布局与组件

`frontend/src/layouts/TechAppShell.vue` 是客户端与管理端共用的唯一布局：

```
TechSidebar（导航） │ TechHeader（标题/塘口切换/告警/用户）
                   │ 公告条 → 实时指标行 → router-view → 状态栏
```

| 组件 | 路径 | 职责 |
| --- | --- | --- |
| `TechSidebar` | `components/tech/` | 分组导航、告警角标、窄屏横向导航 |
| `TechHeader` | `components/tech/` | 纯展示组件，数据由父级传入，内置时钟 |
| `DataGlowCard` | `components/tech/` | 指标卡，按 `status` 切换配色与发光 |

界面数据全部来自真实接口（`realtime` store、`weatherApi`、`ui` store），不内置模拟数据。

## 路由

- 路由定义：`src/router/tech-routes.ts`
- 菜单定义：`src/router/tech-menu.ts`（分组 + emoji 图标）
- 守卫：`createTechRouterGuard`，与后端 `role` 对齐

| 客户端 | 管理端 |
| --- | --- |
| `/dashboard` 控制中心 | `/admin/overview` 运营总览 |
| `/water` 水质分析 | `/admin/users` 用户管理 |
| `/analysis` 指标分析 | `/admin/ponds` 鱼塘管理 |
| `/alerts` 告警中心 | `/admin/applies` 审批中心 |
| `/devices` 设备管理 | `/admin/alerts` 告警总览 |
| `/energy` 能耗管理 | `/admin/logs` 操作日志 |
| `/ponds` 鱼塘管理 | `/admin/settings` 平台配置 |
| `/settings` 系统设置 | `/screen` 数据大屏 |

## 约定

- 新增页面：先在 `tech-routes.ts` 注册，再在 `tech-menu.ts` 加菜单项。
- 新增颜色：只允许加进 `tokens.css`，组件内不得出现十六进制色值。
- 响应式断点：`960px` 以下侧栏转顶部横向导航。

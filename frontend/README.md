# AquaGuard 前端（Vue 3 + TypeScript）

原前端是 `src/main/resources/static` 下的四套原生 HTML/JS（约 1.7 万行，`app.js` 单文件 7145 行）。
这里把它重写为单页应用：一套工程、一套设计令牌、一套请求层，构建产物直接输出到 Spring Boot 的静态目录。

## 技术栈

| 能力 | 选型 | 说明 |
|---|---|---|
| 框架 | Vue 3.5（`<script setup>`） | 组合式 API，全部 TypeScript |
| 构建 | Vite 8（Rolldown） | 产物输出到 `frontend/dist`，与后端完全独立 |
| 路由 | Vue Router 5（hash 模式） | 不需要后端做 SPA fallback，刷新/直链都安全 |
| 状态 | Pinia 4 | `auth` / `pond` / `realtime` / `ui` 四个仓库 |
| 请求 | axios | 统一解包 `{code,message,data}`，401 收口跳登录 |
| 图表 | ECharts 6（按需注册） | 折线、柱状、散点、分布、环图 |
| 时间 | dayjs | 仿真时间换算与格式化 |

## 目录结构

```
frontend/
├─ src/
│  ├─ api/            # 契约层
│  │  ├─ client.ts    # axios 实例、错误归一化、401 出口
│  │  ├─ types.ts     # 与后端 VO/DTO 一一对应的类型
│  │  ├─ auth.ts      # 登录、注册、账号
│  │  ├─ farm.ts      # 鱼塘、监控、历史、电价、告警、日志、设置
│  │  └─ admin.ts     # 平台端：用户、审批、公告、统计
│  ├─ stores/         # 状态层
│  ├─ router/         # 路由表 + 守卫 + 菜单配置
│  ├─ layouts/        # AppShell：侧边导航 + 顶栏 + 公告条
│  ├─ components/     # EChart 包装、PondMap 地图、图标、Toast
│  ├─ views/
│  │  ├─ LoginView.vue
│  │  ├─ app/         # 养殖端 14 个视图
│  │  ├─ admin/       # 管理端 8 个视图
│  │  └─ ScreenView.vue
│  ├─ utils/          # 格式化、仿真时间换算、图表 option 构造
│  ├─ plugins/        # ECharts 按需注册
│  └─ styles/         # tokens.css（设计令牌）+ base.css（组件）
├─ tests/             # Vitest 单测 + Playwright 冒烟
├─ vite.config.ts
└─ vitest.config.ts
```

### 分层约定

- **视图不直接调 axios**，一律走 `api/*` 的具名函数；返回类型来自 `types.ts`。
- **图表配置不写在模板里**，集中在 `utils/charts.ts`，视图只负责传数据。
- **仿真时间换算只在一处**：`offsetToTime()`。后端 `minuteOffset` 是「相对开塘的分钟数」，
  不是时间戳，任何新图表都必须走这个函数，否则横轴会错位。
- **颜色只从令牌取**：`styles/tokens.css` 的 CSS 变量与 `plugins/echarts.ts` 的 `chartColors`
  同源，新增颜色先加令牌。

## 开发与构建

```bash
cd frontend
npm install

npm run dev        # http://localhost:5173，/api 代理到 8080
npm run typecheck  # vue-tsc 类型检查
npm run test       # Vitest 单元测试
npm run build      # 类型检查 + 构建到 dist/
```

端到端冒烟（需要后端 8080 已启动 + 前端 dev 5173 已启动 + 本机 Chrome）：

```bash
npm run dev                                   # 另开一个终端
node tests/e2e/smoke.mjs http://localhost:5173
```

会依次验证：未登录跳转、养殖端/管理端角色切换及入口显隐、登录必填校验、注册弹窗校验与注册后自动登录、
管理员与养殖户双角色分流、管理端 7 页、养殖端 14 页、总览图表、数据大屏、退出登录，并把截图写到
`tests/e2e/screenshots/`。

## 与后端的分工

- 页面本身是公开静态资源，**只有 `/api/**` 走 `AuthInterceptor`**（`WebConfig` 已调整）。
- 未登录调接口返回 401，前端 `api/client.ts` 触发 `onUnauthorized` → 清会话、停轮询、跳登录页。
- 登录区分入口：管理员从「管理端」进，养殖户从「养殖端」进，后端会校验角色与 portal 是否匹配。

## 尚未迁移

- **AI 助手**（`agent/` 的 DeepSeek 工具调用）没有做 UI，缺 `DEEPSEEK_API_KEY` 时后端本来就不可用。
  `api/index.ts` 里保留了 `agentApi.status/history/reset/reject`，补界面即可。

## 数据大屏的地图

大屏中间的「塘口分布与实时状态」是 ECharts `geo` + `effectScatter`，不依赖任何地图 Key：

- 底图用 `src/assets/geo/nanchang.json`（南昌区县）与 `jiangxi.json`（江西地市），
  来自旧版 `static/assets/geo/`，构建时直接打进 chunk。
- 塘口标记按 **id** 分配区县锚点 + 微小偏移，同一口塘每次刷新落点一致，排序变化也不会换位置。
- 数据库里没有经纬度字段，所以面板上标了「示意位置」，不冒充真实定位
  （旧版同样是按百分比把塘口摊在经纬框里）。
- 悬停显示溶氧、面积、品种、所属区县；市/省可切换，市级视图塘口不多时常显名称。

旧版还额外支持腾讯地图 JS API（Key 放在被 gitignore 的 `tmap-config.js`）。现在没有接这条链路：
本地本来就没有 Key，接进来也没法验证。真要用实景地图，在 `PondMap.vue` 里加一个 TMap 分支即可，
其余点位逻辑（id → 坐标）可以复用。

## 回滚

旧版静态资源已备份到项目根的 `.backup-legacy-static/`（未提交）。
前后端分离后后端不再托管页面，如需临时回到「后端直接出页面」的老形态：

```bash
cp -r ../.backup-legacy-static/. ../backend/src/main/resources/static/
```

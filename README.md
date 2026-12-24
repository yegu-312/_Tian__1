# 智慧鱼塘 AquaGuard

鱼塘溶氧与水质管理平台。前后端分离：`frontend/` 是 Vue 3 单页应用，`backend/` 是 Spring Boot 接口服务，两边可独立开发、独立构建、独立部署。

养殖户端的「数字孪生 ↗」会在独立标签页打开三维养殖场。详见[数字孪生中心使用与比赛演示指南](docs/digital-twin.md)，内含 Blender 模型预览、启动步骤、预热方法与数据说明。

区域详情、移动值守、登录交互、智能助手和演示数据库的维护说明分别见 [区域详情](docs/region-details.md)、[移动值守](docs/mobile-duty.md)、[登录交互](docs/login-interactions.md)、[助手使用说明](docs/agent-playbook.md) 和 [演示数据](docs/demo-data.md)。

## 目录结构

```
_Tian__1/
├─ frontend/              # Vue 3 + TypeScript + Vite
│  ├─ src/
│  │  ├─ api/             # 契约层：axios 实例 + 与后端 VO 对应的类型
│  │  ├─ stores/          # Pinia：auth / pond / realtime / ui
│  │  ├─ router/          # hash 路由 + 登录守卫 + 菜单
│  │  ├─ layouts/         # AppShell：侧边导航 + 顶栏
│  │  ├─ components/      # EChart、PondMap、图标
│  │  ├─ views/           # 登录页、养殖端、管理端、数据大屏、数字孪生中心
│  │  ├─ utils/           # 格式化、仿真时间换算、图表 option
│  │  └─ styles/          # tokens.css + base.css
│  ├─ public/             # 静态资源（登录页底图等）
│  ├─ tests/              # Vitest 单测 + Playwright 冒烟
│  └─ vite.config.ts
├─ backend/               # Spring Boot 3.5 + MyBatis-Plus + MySQL 8
│  ├─ src/main/java/com/example/fished/
│  │  ├─ controller/      # REST 接口，统一前缀 /api
│  │  ├─ service/         # 业务逻辑
│  │  ├─ mapper/          # MyBatis-Plus
│  │  ├─ entity/ dto/ vo/ # 数据模型
│  │  ├─ config/          # 拦截器、跨域、调度
│  │  └─ agent/           # DeepSeek 工具调用（可选）
│  ├─ src/main/resources/
│  │  ├─ application.properties
│  │  └─ schema.sql       # 建表 + 初始化数据
│  ├─ src/test/
│  └─ pom.xml
├─ docs/                  # 需求与设计文档
└─ README.md
```

## 环境要求

| 依赖 | 版本 |
|---|---|
| JDK | 17+（本机验证用 21） |
| Node.js | 20+（本机验证用 22） |
| MySQL | 8.x，库名 `fishpond` |
| Maven | 用 `backend/mvnw` 即可，无需单独安装 |

## 快速开始

### 1. 数据库

```sql
CREATE DATABASE fishpond DEFAULT CHARSET utf8mb4;
```

建表与初始数据由 `backend/src/main/resources/schema.sql` 在启动时自动执行（`spring.sql.init.mode=always`）。

连接信息在 `backend/src/main/resources/application.properties`，默认 `root/123456`；
本机密码不同可以用命令行覆盖，不必改文件：

```bash
# Windows
backend\mvnw.cmd spring-boot:run -Dspring-boot.run.arguments="--spring.datasource.password=你的密码"
# macOS / Linux
./backend/mvnw -f backend/pom.xml spring-boot:run -Dspring-boot.run.arguments="--spring.datasource.password=你的密码"
```

### 2. 启动后端（端口 8080）

```bash
cd backend
./mvnw spring-boot:run          # Windows 用 mvnw.cmd
```

### 3. 启动前端（端口 5173）

```bash
cd frontend
npm install
npm run dev
```

打开 http://localhost:5173 ，`/api/*` 由 Vite 代理到 `http://localhost:8080`，开发期不需要处理跨域。

默认账号：管理员 `admin / 123456`（直接落在 `/admin/overview`），养殖户 `farmer / 123456`（落在 `/overview`）。
两个角色共用同一个登录入口，后端按账号角色分流，前端不再让用户选「入口」。

## 构建与部署

```bash
# 前端：产物在 frontend/dist，可交给 Nginx / 对象存储 / 任意静态服务器
cd frontend && npm run build

# 后端：产物在 backend/target/fished-0.0.1-SNAPSHOT.jar
cd backend && ./mvnw -DskipTests package
```

后端**不再托管页面**，部署时两种接法：

- **同域**：Nginx 把 `/` 指向 `frontend/dist`，把 `/api` 反代到 `127.0.0.1:8080`；
- **跨域**：前端另起域名，则需要放开 `backend/.../config/WebConfig.java` 里的 CORS 白名单并带 Cookie 跨域（当前配置按同域假设，未开启）。

前端用 hash 路由（`/#/overview`），刷新和直链都不依赖后端 fallback。

## 测试

```bash
cd frontend
npm run typecheck                 # vue-tsc
npm run test                      # Vitest 单测
npm run dev                       # 另开终端，供下面冒烟用
node tests/e2e/smoke.mjs          # Playwright 冒烟，默认打 http://localhost:5173
```

冒烟覆盖：未登录拦截、登录/注册切换、管理员与养殖户分流、管理端 7 页、养殖端 14 页、
图表与大屏渲染、退出登录，共 37 项，截图输出到 `frontend/tests/e2e/screenshots/`。

## 文档

- `docs/PRD-智慧鱼塘-v1.0.md`：产品需求
- `frontend/README.md`：前端分层约定、目录说明、图表与地图实现细节

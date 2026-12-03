# 本地联调数据说明

> 仓库里**只有代码，没有数据库**。MySQL 里的数据（塘口、采样、账号）不会随 GitHub 一起走，
> 所以新环境 clone 下来默认是空库 —— 这就是"跑起来了但页面上没有数据"的原因。
> 按下面的步骤走一遍，就有数据了。

---

## 一、最少步骤（开箱即可看到实时数据）

```bash
# 1. 建一个空库（只建库，不用建表；后端启动会自己建 12 张表）
CREATE DATABASE fishpond DEFAULT CHARACTER SET utf8mb4;

# 2. 启动后端（会自动：建表 → 建 admin → 建联调账号 farmer → 建「一号塘」并归到 farmer 名下）
cd backend
./mvnw spring-boot:run

# 3. 启动前端
cd frontend
npm install
npm run dev        # http://localhost:5173
```

默认账号（**首次启动自动创建**）：

| 账号 | 密码 | 角色 | 说明 |
|---|---|---|---|
| `admin` | `123456` | 平台管理员 | 看全部塘口、审批、平台配置 |
| `farmer` | `123456` | 养殖户 | 已预置实名，名下自动持有「一号塘」 |

登录 `farmer` 就能看到「一号塘」的实时溶氧、水温、pH、氨氮。

> 若数据库账号密码与 `application.properties` 里的 `root/123456` 不同，先改这个文件，
> 或用 `application-local.properties`（该文件已被 `.gitignore` 忽略，适合放本机配置）。

---

## 二、要"看起来数据很多"，再导这三个脚本

**顺序很重要：必须先启动过一次后端**（保证 `sys_user` 里有 `farmer` 账号），
否则 `ponds-100.sql` 里的 `owner_id` 会取到 NULL，塘口归属不到任何人，养殖户仍然看不到。

```bash
# 100 口江西县区联调塘（79 口在养 + 7 口待审），全部归 farmer
mysql -uroot -p fishpond < backend/src/main/resources/demo/ponds-100.sql

# 告警 60 条 + 审批单 40 条（建塘/弃置/删除混合）
mysql -uroot -p fishpond < backend/src/main/resources/demo/admin-demo-data.sql

# 公告 2 条
mysql -uroot -p fishpond < backend/src/main/resources/demo/notices-demo.sql
```

导完后 `farmer / 123456` 能看到 100 口塘，管理端审批页有待办。

这三个脚本都是**幂等**的（按名称/编号去重），重复执行不会插重复数据。

---

## 三、为什么"历史曲线"一开始是空的

`do_sample`（历史采样表）是**运行时累积**的，仓库里没有历史数据。多久才有曲线，取决于采样步长：

| `sim_setting.step_seconds` | 含义 | 1 小时后约有多少点 |
|---|---|---|
| **60**（建表默认值） | 每次 tick 推进 60 秒，即 **60 倍速** | 约 3600 点 |
| **1** | 每次 tick 推进 1 秒，即**真实时间** | 约 60 点 |

改法：系统设置页可改，或直接改库：

```sql
UPDATE sim_setting SET step_seconds = 1;   -- 改成真实时间
```

> 说明：`step_seconds` 存在数据库里，**不在代码里**。所以"我这台机器是真时间、别人的机器是 60 倍速"
> 是完全可能的 —— 这属于配置差异，不是 bug。

---

## 四、常见"没数据"排查顺序

| 现象 | 原因 | 处理 |
|---|---|---|
| 页面全空，接口返回 403「请先完成实名认证」 | 账号未实名（`sys_user.verified_at` 为空） | 用 `farmer`/`admin`（已预置），或先在 `/verify` 页完成认证 |
| 页面显示「还没有鱼塘」 | 当前账号名下没有塘口 | 用 `admin` 看全部；或导 `ponds-100.sql`；或用养殖户提交建塘申请 |
| 后端起不来，报 `Table 'fishpond.pond_config' doesn't exist` | 旧版 `schema.sql` 缺建表语句（已修复） | 拉最新代码，删除旧库重建，或手动补 7 张表 |
| 实时有数字，但历史/指标分析空白 | `do_sample` 还没累积到采样点 | 等几分钟；或把 `step_seconds` 调大加速累积 |
| 连不上数据库 | `application.properties` 的账号密码与本地 MySQL 不一致 | 改配置或建 `application-local.properties` |

---

## 五、给"另一台机器"最省事的方案

如果你希望对方 clone 下来**立刻就有完整数据**（含历史曲线），可以把本地库导成一份 SQL 一起放上去：

```bash
# 结构 + 数据（不含 do_sample 大表，体积小；历史重新跑就有了）
mysqldump -uroot -p --no-data fishpond > db/schema-only.sql
mysqldump -uroot -p --ignore-table=fishpond.do_sample fishpond > db/init-demo.sql
```

把 `db/init-demo.sql` 提交到仓库，对方执行一次即可。注意别把真实密码、真实身份信息导进去。

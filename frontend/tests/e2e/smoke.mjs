/**
 * 端到端冒烟测试：真实 Chrome + 真实后端
 * 运行前提：后端已在 8080 启动，前端已构建或 dev server 在 5173
 * 用法：node tests/e2e/smoke.mjs [baseUrl]
 */
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'

const BASE = process.argv[2] || 'http://localhost:8080'
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const SHOT_DIR = 'tests/e2e/screenshots'

const results = []
const consoleErrors = []

function record(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`)
}

/** 等页面标题变成期望值，避免读到上一个路由的残留标题 */
async function waitTitle(page, expected) {
  try {
    await page.waitForFunction(
      (title) => document.querySelector('.page-title')?.textContent?.trim() === title,
      expected,
      { timeout: 12000 },
    )
    return true
  } catch {
    return false
  }
}

async function main() {
  mkdirSync(SHOT_DIR, { recursive: true })

  const browser = await chromium.launch({ executablePath: CHROME, headless: true })
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const page = await context.newPage()

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text())
  })
  page.on('pageerror', (error) => consoleErrors.push(`pageerror: ${error.message}`))

  // 1. 未登录访问受保护路由应被守卫送到登录页
  await page.goto(`${BASE}/#/overview`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.login-card', { timeout: 15000 })
  record('未登录访问 /overview 被重定向到登录页', page.url().includes('/login'), page.url())
  await page.screenshot({ path: `${SHOT_DIR}/01-login.png` })

  // 2. 养殖端登录：管理员从用户端登录应被拒绝
  await page.fill('input[autocomplete="username"]', 'admin')
  await page.fill('input[autocomplete="current-password"]', '123456')
  await page.click('button[type="submit"]')
  await page.waitForSelector('.login-error', { timeout: 10000 })
  const portalError = (await page.textContent('.login-error')) ?? ''
  record('管理员从养殖端登录被拒绝', portalError.includes('管理端'), portalError)

  // 3. 切到管理端登录
  await page.click('.tabs .tab:nth-child(2)')
  await page.fill('input[autocomplete="username"]', 'admin')
  await page.fill('input[autocomplete="current-password"]', '123456')
  await page.click('button[type="submit"]')
  await page.waitForURL(/#\/admin\/overview/, { timeout: 15000 })
  await page.waitForSelector('.page-title', { timeout: 10000 })
  await page.waitForTimeout(1200)
  record('管理端登录成功并进入平台总览', true, page.url())
  await page.screenshot({ path: `${SHOT_DIR}/02-admin-overview.png` })

  // 4. 管理端各页
  const adminPages = [
    ['users', '用户管理'],
    ['ponds', '鱼塘管理'],
    ['applies', '建塘审批'],
    ['notices', '公告通知'],
    ['alerts', '告警总览'],
    ['logs', '操作日志'],
    ['settings', '平台设置'],
  ]
  for (const [path, expected] of adminPages) {
    await page.goto(`${BASE}/#/admin/${path}`, { waitUntil: 'networkidle' })
    const ok = await waitTitle(page, expected)
    const title = (await page.textContent('.page-title')) ?? ''
    record(`管理端 ${path} 渲染`, ok, title.trim())
  }
  await page.goto(`${BASE}/#/admin/users`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  await page.screenshot({ path: `${SHOT_DIR}/03-admin-users.png` })

  // 5. 养殖端各页（管理员账号也可查看业务页）
  const farmPages = [
    ['overview', '鱼塘运行总览'],
    ['water', '水质检测'],
    ['metric-do', '指标分析'],
    ['history', '历史记录'],
    ['aerator', '增氧策略'],
    ['clock', '鱼塘时钟'],
    ['electricity', '电价管理'],
    ['ponds', '鱼塘管理'],
    ['pond-profile', '塘口档案'],
    ['pond-apply', '建塘申请'],
    ['pond', '水体参数'],
    ['alerts', '告警中心'],
    ['logs', '系统日志'],
    ['settings', '系统设置'],
  ]
  for (const [path, expected] of farmPages) {
    await page.goto(`${BASE}/#/${path}`, { waitUntil: 'networkidle' })
    const ok = await waitTitle(page, expected)
    const title = (await page.textContent('.page-title')) ?? ''
    record(`养殖端 ${path} 渲染`, ok, title.trim())
    await page.waitForTimeout(200)
  }

  // 6. 总览页核心内容：四张指标卡 + ECharts canvas
  await page.goto(`${BASE}/#/overview`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.stat-value', { timeout: 10000 })
  await page.waitForTimeout(1500)
  const statCount = await page.locator('.stat').count()
  const canvasCount = await page.locator('canvas').count()
  record('总览页指标卡渲染', statCount >= 4, `${statCount} 张卡片`)
  record('总览页 ECharts 画布渲染', canvasCount >= 1, `${canvasCount} 个 canvas`)
  await page.screenshot({ path: `${SHOT_DIR}/04-overview.png` })

  // 7. 数据大屏
  await page.goto(`${BASE}/#/screen`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.screen-title', { timeout: 10000 })
  await page.waitForTimeout(1800)
  const kpiCount = await page.locator('.kpi').count()
  record('数据大屏渲染', kpiCount >= 4, `${kpiCount} 个 KPI`)
  const mapCanvas = await page.locator('.map-box canvas').count()
  record('数据大屏地图渲染', mapCanvas >= 1, `${mapCanvas} 个地图画布`)
  const mapTabs = await page.locator('.map-tabs button').count()
  record('地图市/省切换存在', mapTabs === 2, `${mapTabs} 个切换按钮`)
  await page.screenshot({ path: `${SHOT_DIR}/05-screen.png` })

  await page.click('.map-tabs button:nth-child(2)')
  await page.waitForTimeout(700)
  const provinceCanvas = await page.locator('.map-box canvas').count()
  record('地图可切到省级视图', provinceCanvas >= 1, `${provinceCanvas} 个画布`)
  await page.screenshot({ path: `${SHOT_DIR}/06-screen-province.png` })
  await page.click('.map-tabs button:nth-child(1)')

  // 8. 退出登录
  await page.goto(`${BASE}/#/overview`, { waitUntil: 'networkidle' })
  await page.click('.sidebar-foot button[title="退出登录"]')
  await page.waitForSelector('.login-card', { timeout: 10000 })
  record('退出登录回到登录页', page.url().includes('/login'), page.url())

  // 9. 会话失效后的接口调用应回到登录页
  await page.goto(`${BASE}/#/overview`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.login-card', { timeout: 10000 })
  record('退出后再次访问被拦截', true, page.url())

  await browser.close()

  const failed = results.filter((r) => !r.ok)
  if (consoleErrors.length) {
    console.log('\n控制台错误：')
    consoleErrors.forEach((e) => console.log('  -', e))
  }
  console.log(`\n${results.length - failed.length}/${results.length} 项通过`)
  if (failed.length) {
    console.log('失败项：')
    failed.forEach((f) => console.log('  -', f.name, f.detail))
    process.exit(1)
  }
}

main().catch((error) => {
  console.error('E2E 运行失败：', error)
  process.exit(1)
})

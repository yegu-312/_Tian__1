/**
 * 端到端冒烟测试：真实 Chrome + 真实后端
 * 运行前提：后端已在 8080 启动，前端已构建或 dev server 在 5173
 * 用法：node tests/e2e/smoke.mjs [baseUrl]
 */
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'

const BASE = process.argv[2] || 'http://localhost:5173'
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
  await page.waitForTimeout(700)
  await page.screenshot({ path: `${SHOT_DIR}/01-login.png` })

  // 2. 设计稿要求的「养殖端 / 管理端」角色切换
  const roleLabels = await page.locator('.role-option').allTextContents()
  record(
    '角色切换为「养殖端 / 管理端」',
    roleLabels.length === 2 &&
      roleLabels[0].trim() === '养殖端' &&
      roleLabels[1].trim() === '管理端',
    roleLabels.map((t) => t.trim()).join(' | '),
  )
  const roleIcons = await page.locator('.role-option svg').count()
  record('两个角色入口均含设计稿图标', roleIcons === 2, `${roleIcons} 个图标`)

  // 3. 养殖端显示微信/注册入口，管理端隐藏
  const farmerWechat = await page.locator('.wechat-login').isVisible()
  const farmerRegister = await page.locator('.register-line').isVisible()
  const farmerOther = await page.locator('.other-login').isVisible()
  record('养殖端显示微信与注册入口', farmerWechat && farmerRegister && farmerOther,
    `wechat=${farmerWechat} register=${farmerRegister} other=${farmerOther}`)

  await page.click('.role-option:nth-child(2)')
  await page.waitForTimeout(300)
  const adminWechat = await page.locator('.wechat-login').count()
  const adminRegister = await page.locator('.register-line').count()
  const adminOther = await page.locator('.other-login').count()
  record('管理端隐藏微信与注册入口', adminWechat === 0 && adminRegister === 0 && adminOther === 0,
    `wechat=${adminWechat} register=${adminRegister} other=${adminOther}`)
  await page.screenshot({ path: `${SHOT_DIR}/02-login-admin-role.png` })

  await page.click('.role-option:nth-child(1)')
  await page.waitForTimeout(200)

  // 4. 表单必填校验
  await page.click('button[type="submit"]')
  await page.waitForTimeout(300)
  const validationMessage = (await page.textContent('.form-message')) ?? ''
  const errorShells = await page.locator('.input-shell.has-error').count()
  record('空提交显示必填校验提示', validationMessage.includes('请输入账号或手机号') && errorShells === 1,
    `${validationMessage.trim()} / ${errorShells} 个错误字段`)

  // 5. 立即注册打开真实注册弹窗，注册成功自动登录
  await page.click('.register-line .text-link')
  await page.waitForSelector('.register-dialog', { timeout: 10000 })
  await page.screenshot({ path: `${SHOT_DIR}/02-login-register.png` })
  await page.click('.register-dialog button[type="submit"]')
  await page.waitForTimeout(250)
  const registerMessage = (await page.textContent('.register-dialog .form-message')) ?? ''
  record('注册弹窗空提交显示校验提示', registerMessage.includes('请输入注册账号'), registerMessage.trim())

  const newUsername = `qa_${Date.now()}`
  await page.fill('#registerUsername', newUsername)
  await page.fill('#registerPassword', '123456')
  await page.fill('#registerConfirm', '123456')
  await page.click('.register-dialog button[type="submit"]')
  await page.waitForURL(/#\/overview$/, { timeout: 15000 })
  await page.waitForSelector('.stat', { timeout: 10000 })
  record('注册成功后自动登录进入工作台', true, `${newUsername} → ${page.url()}`)
  await page.click('.sidebar-foot button[title="退出登录"]')
  await page.waitForSelector('.login-card', { timeout: 10000 })

  // 6. 管理端入口登录管理员账号
  await page.click('.role-option:nth-child(2)')
  await page.fill('input[autocomplete="username"]', 'admin')
  await page.fill('input[autocomplete="current-password"]', '123456')
  await page.click('button[type="submit"]')
  await page.waitForURL(/#\/admin\/overview/, { timeout: 15000 })
  await page.waitForSelector('.page-title', { timeout: 10000 })
  await page.waitForTimeout(1200)
  record('管理端入口登录后进入管理台', true, page.url())
  await page.screenshot({ path: `${SHOT_DIR}/03-admin-overview.png` })

  // 6. 管理端各页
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
  await page.screenshot({ path: `${SHOT_DIR}/04-admin-users.png` })

  // 6.1 鱼塘管理：大量数据分页 + 城市/县区级联筛选
  await page.goto(`${BASE}/#/admin/ponds`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.filter-toolbar', { timeout: 10000 })
  await page.waitForFunction(
    () => {
      const text = document.querySelector('.pill[data-tone="info"]')?.textContent ?? ''
      return /共\s*\d{3,}\s*口塘/.test(text)
    },
    undefined,
    { timeout: 10000 },
  )
  const pondTotalText = (await page.textContent('.pill[data-tone="info"]')) ?? ''
  record('鱼塘列表加载 100+ 条测试数据', /共\s*\d{3,}\s*口塘/.test(pondTotalText), pondTotalText.trim())

  await page.locator('.region-filter select').nth(0).selectOption('赣州市')
  await page.waitForTimeout(800)
  const cityCells = await page.locator('tbody tr td:nth-child(2)').allTextContents()
  record(
    '城市筛选后仅显示赣州市鱼塘',
    cityCells.length > 0 && cityCells.every((text) => text.trim() === '赣州市'),
    `${cityCells.length} 行`,
  )

  await page.locator('.region-filter select').nth(1).selectOption('章贡区')
  await page.waitForTimeout(800)
  const countyCells = await page.locator('tbody tr td:nth-child(3)').allTextContents()
  record(
    '县区筛选后仅显示章贡区鱼塘',
    countyCells.length > 0 && countyCells.every((text) => text.trim() === '章贡区'),
    `${countyCells.length} 行`,
  )
  await page.screenshot({ path: `${SHOT_DIR}/04-admin-ponds-filtered.png` })

  // 7. 养殖端各页（管理员账号也可查看业务页）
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

  // 8. 总览页核心内容：四张指标卡 + ECharts canvas
  await page.goto(`${BASE}/#/overview`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.stat-value', { timeout: 10000 })
  await page.waitForTimeout(1500)
  const statCount = await page.locator('.stat').count()
  const canvasCount = await page.locator('canvas').count()
  record('总览页指标卡渲染', statCount >= 4, `${statCount} 张卡片`)
  record('总览页 ECharts 画布渲染', canvasCount >= 1, `${canvasCount} 个 canvas`)
  await page.screenshot({ path: `${SHOT_DIR}/05-overview.png` })

  // 9. 数据大屏
  await page.goto(`${BASE}/#/screen`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.screen', { timeout: 10000 })
  await page.waitForTimeout(1800)
  const kpiCount = await page.locator('.todo-card').count()
  record('数据大屏渲染', kpiCount >= 3, `${kpiCount} 个待办卡片`)
  const mapCanvas = await page.locator('.screen-map canvas').count()
  record('数据大屏地图渲染', mapCanvas >= 1, `${mapCanvas} 个地图画布`)
  const mapCrumbs = await page.locator('.map-crumb .crumb').count()
  record('地图层级入口存在', mapCrumbs >= 1, `${mapCrumbs} 个层级入口`)
  await page.screenshot({ path: `${SHOT_DIR}/06-screen.png` })

  await page.waitForTimeout(700)
  const provinceCanvas = await page.locator('.screen-map canvas').count()
  record('大屏地图持续渲染', provinceCanvas >= 1, `${provinceCanvas} 个画布`)
  await page.screenshot({ path: `${SHOT_DIR}/07-screen-province.png` })

  // 10. 退出登录
  await page.goto(`${BASE}/#/overview`, { waitUntil: 'networkidle' })
  await page.click('.sidebar-foot button[title="退出登录"]')
  await page.waitForSelector('.login-card', { timeout: 10000 })
  record('退出登录回到登录页', page.url().includes('/login'), page.url())

  // 11. 会话失效后的接口调用应回到登录页
  await page.goto(`${BASE}/#/overview`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.login-card', { timeout: 10000 })
  record('退出后再次访问被拦截', true, page.url())

  // 12. 养殖端入口登录养殖户账号，应按角色进入工作台
  await page.click('.role-option:nth-child(1)')
  await page.fill('input[autocomplete="username"]', 'farmer')
  await page.fill('input[autocomplete="current-password"]', '123456')
  await page.click('button[type="submit"]')
  await page.waitForURL(/#\/overview$/, { timeout: 15000 })
  await page.waitForSelector('.stat', { timeout: 10000 })
  record('养殖端入口登录后进入工作台', true, page.url())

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

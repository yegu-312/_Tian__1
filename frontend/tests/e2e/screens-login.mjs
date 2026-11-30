/**
 * 登录页视觉检查：多分辨率 + 管理端角色态截图
 * 用法：node tests/e2e/screens-login.mjs [baseUrl]
 */
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'

const BASE = process.argv[2] || 'http://localhost:5173'
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const OUT = 'tests/e2e/screenshots'

const sizes = [
  { name: 'desktop-1440x900', width: 1440, height: 900 },
  { name: 'desktop-1920x1080', width: 1920, height: 1080 },
  { name: 'laptop-1366x768', width: 1366, height: 768 },
  { name: 'tablet-1024x768', width: 1024, height: 768 },
  { name: 'mobile-390x844', width: 390, height: 844 },
]

async function main() {
  mkdirSync(OUT, { recursive: true })
  const browser = await chromium.launch({ executablePath: CHROME, headless: true })

  for (const size of sizes) {
    const page = await browser.newPage({ viewport: { width: size.width, height: size.height } })
    await page.goto(`${BASE}/#/login`, { waitUntil: 'networkidle' })
    await page.waitForSelector('.login-card', { timeout: 15000 })
    await page.waitForTimeout(600)
    await page.screenshot({ path: `${OUT}/qa-login-${size.name}.png` })
    console.log('shot', size.name)
    await page.close()
  }

  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  await page.goto(`${BASE}/#/login`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.login-card')
  await page.click('.role-option:nth-child(2)')
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${OUT}/qa-login-admin-role.png` })
  console.log('shot admin-role')
  await browser.close()
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})

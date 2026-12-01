/**
 * 公告管理 E2E：往期列表 + 发布 + 编辑 + 上下架 + 删除
 * 用法：node tests/e2e/notices.mjs [baseUrl]
 */
import { chromium } from 'playwright-core'

const BASE = process.argv[2] || 'http://127.0.0.1:4173'
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const results = []

function record(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`)
}

async function main() {
  const browser = await chromium.launch({ executablePath: CHROME, headless: true })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })

  await page.goto(`${BASE}/#/login`, { waitUntil: 'networkidle' })
  await page.click('.role-option:nth-child(2)')
  await page.fill('input[autocomplete="username"]', 'admin')
  await page.fill('input[autocomplete="current-password"]', '123456')
  await page.click('button[type="submit"]')
  await page.waitForURL(/admin\/overview/, { timeout: 15000 })

  await page.goto(`${BASE}/#/admin/notices`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.notice-list li', { timeout: 10000 })
  const initialCount = await page.locator('.notice-list li').count()
  record('往期公告列表已加载', initialCount >= 12, `${initialCount} 条`)

  const title = `QA公告-${Date.now()}`
  const editedTitle = `${title}-已编辑`
  await page.fill('.notice-form-card input.input', title)
  await page.fill('.notice-form-card textarea', '这是一条自动化测试公告。')
  await page.selectOption('.notice-form-card select', 'warn')
  await page.click('.notice-form-card button[type="submit"]')
  await page.waitForTimeout(800)

  const createdItem = page.locator('.notice-list li').filter({ hasText: title })
  record('发布公告后出现在往期列表', (await createdItem.count()) === 1)

  await createdItem.getByRole('button', { name: '编辑' }).click()
  await page.waitForTimeout(200)
  const formTitle = await page.inputValue('.notice-form-card input.input')
  record('编辑公告会回填原标题', formTitle === title, formTitle)
  await page.fill('.notice-form-card input.input', editedTitle)
  await page.fill('.notice-form-card textarea', '这是一条已经编辑过的自动化测试公告。')
  await page.click('.notice-form-card button[type="submit"]')
  await page.waitForTimeout(800)

  const editedItem = page.locator('.notice-list li').filter({ hasText: editedTitle })
  record('编辑公告后标题已更新', (await editedItem.count()) === 1)

  await editedItem.getByRole('button', { name: '下架' }).click()
  await page.waitForTimeout(500)
  const offlineItem = page.locator('.notice-list li').filter({ hasText: editedTitle })
  record('公告可以下架', (await offlineItem.innerText()).includes('已下架'))

  await offlineItem.getByRole('button', { name: '发布' }).click()
  await page.waitForTimeout(500)
  const republishedItem = page.locator('.notice-list li').filter({ hasText: editedTitle })
  record('公告可以重新发布', (await republishedItem.innerText()).includes('已发布'))

  page.once('dialog', (dialog) => dialog.accept())
  await republishedItem.getByRole('button', { name: '删除' }).click()
  await page.waitForTimeout(800)
  record('公告可以删除', (await page.locator('.notice-list li').filter({ hasText: editedTitle }).count()) === 0)

  await browser.close()

  const failed = results.filter((item) => !item.ok)
  console.log(`\n${results.length - failed.length}/${results.length} 项通过`)
  if (failed.length) process.exit(1)
}

main().catch((error) => {
  console.error('公告 E2E 失败：', error)
  process.exit(1)
})

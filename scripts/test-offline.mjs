import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { preview } from 'vite'
const browser = await chromium.launch(
  process.env.CI ? {} : { channel: 'chrome' },
)
const server = await preview({
  base: '/PianoLens/',
  preview: { host: '127.0.0.1', port: 0 },
})
try {
  const ctx = await browser.newContext({
    viewport: { width: 1180, height: 820 },
    hasTouch: true,
  })
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const url = server.resolvedUrls.local[0]
  page.setDefaultTimeout(10000)
  const blocked = await ctx.newPage()
  blocked.on('pageerror', (e) => errors.push(e.message))
  await blocked.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('Storage disabled')
      },
    })
  })
  await blocked.goto(url + '#score=sky')
  await blocked.waitForSelector('.measure')
  assert.match(await blocked.locator('#notice').textContent(), /存储不可用/)
  await blocked.close()
  await page.addInitScript(() => {
    window.starts = 0
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.starts++
      return start.apply(this, args)
    }
  })
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seed')) {
      localStorage.setItem('lens.v1.sky.musicxml', '{"speed":75,"muted":null}')
      sessionStorage.setItem('seed', 'yes')
    }
  })
  await page.goto(url + '#score=sky')
  await page.waitForSelector('.measure')
  assert.equal(await page.locator('#speed b').textContent(), '75%')
  await page.click('#settings')
  const download = page.waitForEvent('download')
  await page.getByText('导出', { exact: true }).click()
  const file = await (await download).path()
  const data = JSON.parse(await readFile(file, 'utf8'))
  assert.equal(data.songs['sky.musicxml'].speed, 75)
  page.on('dialog', (d) => d.accept())
  await Promise.all([
    page.waitForEvent('load'),
    page.getByText('重置', { exact: true }).click(),
  ])
  await page.waitForSelector('.measure')
  assert.equal(await page.locator('#speed b').textContent(), '50%')
  await page.click('#settings')
  await Promise.all([
    page.waitForEvent('load'),
    page.setInputFiles('#panel input[type=file]', file),
  ])
  await page.waitForSelector('.measure')
  assert.equal(await page.locator('#speed b').textContent(), '75%')
  await page.click('#settings')
  await page.getByText('下载离线曲库', { exact: true }).click()
  await page.waitForFunction(
    () =>
      document
        .querySelector('.records [role=status]')
        .textContent.includes('已下载'),
    null,
    { timeout: 15000 },
  )
  await ctx.setOffline(true)
  await page.goto(url + '?offline=1#score=canon')
  await page.waitForSelector('.measure')
  assert.equal(await page.locator('.measure').count(), 93)
  await page.click('#play')
  await page.waitForFunction(() => window.starts > 0)
  assert.deepEqual(errors, [])
  console.log(
    'PASS: preference recovery, export/reset/import and offline playback under /PianoLens/',
  )
} finally {
  await browser.close()
  await server.close()
}

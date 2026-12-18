// Reproducible stress case, not a CI threshold. Report scheduled vs audio
// clock time. This does not measure speaker latency or peak process memory.
import { chromium } from 'playwright'
import { preview } from 'vite'
const browser = await chromium.launch(
  process.env.CI ? {} : { channel: 'chrome' },
)
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
try {
  for (const id of ['sky', 'canon']) {
    const page = await browser.newPage({
      viewport: { width: 1180, height: 820 },
      hasTouch: true,
    })
    await page.addInitScript(() => {
      const stats = (window.stats = { lags: [], bytes: 0 })
      localStorage.setItem(
        'lens.v1.canon.musicxml',
        JSON.stringify({ speed: 100, loop: [85, 85] }),
      )
      const start = AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start = function (when) {
        stats.first ??= performance.now() - stats.tap
        stats.lags.push(Math.round(1000 * (this.context.currentTime - when)))
        return start.call(this, when)
      }
      const decode = AudioContext.prototype.decodeAudioData
      AudioContext.prototype.decodeAudioData = async function (...args) {
        const buffer = await decode.apply(this, args)
        stats.bytes += buffer.numberOfChannels * buffer.length * 4
        return buffer
      }
    })
    if (id === 'sky')
      await page.route('**/piano/A0.mp3', async (route) => {
        await new Promise((done) => setTimeout(done, 2500))
        await route.continue().catch(() => {})
      })
    await page.goto(server.resolvedUrls.local[0] + '#score=' + id)
    await page.waitForSelector('.measure')
    await page.evaluate(() => {
      window.stats.tap = performance.now()
      document.querySelector('#play').click()
    })
    await page.waitForFunction(() => window.stats.lags.length > 0)
    await page.waitForTimeout(200)
    console.log(
      id,
      await page.evaluate(() => ({
        firstScheduledMs: Math.round(window.stats.first),
        decodedMiB: Math.round((window.stats.bytes / 1048576) * 10) / 10,
      })),
    )
    if (id === 'canon') {
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 3 })
      for (const selector of ['#plus', '#minus', '#plus', '#minus']) {
        await page.evaluate((sel) => {
          window.stats.lags = []
          window.stats.row = document.querySelector('.system')
          window.stats.zoom = performance.now()
          document.querySelector(sel).click()
        }, selector)
        await page.waitForFunction(() => !window.stats.row.isConnected)
        const ms = await page.evaluate(() =>
          Math.round(performance.now() - window.stats.zoom),
        )
        await page.waitForTimeout(500)
        const lags = await page.evaluate(() => window.stats.lags)
        if (!lags.length) throw Error('没有检测到采样播放')
        console.log(selector, {
          layoutMs: ms,
          notes: lags.length,
          late: lags.filter((v) => v > 0).length,
          maxLateMs: Math.max(0, ...lags),
        })
      }
    }
    await page.close()
  }
} finally {
  await browser.close()
  await server.close()
}

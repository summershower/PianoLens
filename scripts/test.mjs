import { preview } from 'vite'
import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
const web = process.env.WK,
  browser = await (web ? webkit : chromium).launch(
    web ? {} : process.env.CI ? {} : { channel: 'chrome' },
  )
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
const url = 'http://127.0.0.1:' + server.httpServer.address().port
const page = await browser.newPage({
  viewport: { width: 1180, height: 820 },
  hasTouch: true,
})
page.setDefaultTimeout(process.env.PIANOLENS_TEST_URL ? 60000 : 6000)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 100))
})
await page.addInitScript(() => {
  window.sounds = []
  window.clicks = []
  const oscillatorStart = OscillatorNode.prototype.start
  OscillatorNode.prototype.start = function (...args) {
    window.clicks.push([args[0], this.frequency.value])
    return oscillatorStart.apply(this, args)
  }
  const start = AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start = function (...args) {
    window.sounds.push([
      args[0],
      this.buffer?.duration,
      this.playbackRate.value,
    ])
    return start.apply(this, args)
  }
})
const tap = (s) => page.locator(s).tap()
const state = () =>
  page.evaluate(() => [
    document.querySelector('#location strong').textContent,
    document.querySelector('#speed span').textContent,
    Array.from(document.querySelectorAll('.down'), (k) =>
      k.getAttribute('aria-label'),
    ),
    window.sounds.length,
    document.querySelector('#play').ariaLabel,
    document.querySelector('#progress').value,
  ])
try {
  await page.goto(process.env.PIANOLENS_TEST_URL || url + '/#score=sky', {
    waitUntil: 'networkidle',
  })
  await page.waitForSelector('.measure')
  assert.equal(await page.locator('.measure').count(), 60)
  assert.equal(await page.locator('.key').count(), 88)
  assert.deepEqual((await state())[2], ['A4', 'C5', 'E5'])
  console.log('opened', await state())
  await tap('#play')
  await page.waitForFunction(() => window.sounds.length >= 5)
  await tap('#play')
  console.log(
    'audio',
    await state(),
    await page.evaluate(() => window.sounds.slice(0, 5)),
  )
  assert.equal((await state())[4], '播放')
  await tap('#next')
  await tap('#prev')
  await tap('#lh')
  assert.equal(await page.locator('.leftKey').count(), 0)
  await tap('#lh')
  await tap('#concert')
  assert.equal((await state())[1], '130 BPM')
  await tap('#practice')
  await tap('#speed')
  await tap('.group button:nth-child(3)')
  await tap('#panel h2 button')
  assert.equal((await state())[1], '98 BPM')
  await tap('#location')
  await page.locator('#start').selectOption('9')
  await tap('#apply')
  await page.waitForTimeout(500)
  assert.equal((await state())[0], '9')
  assert.deepEqual((await state())[2], ['A4', 'G7'])
  await tap('#loop')
  await page.locator('#end').selectOption('9')
  await tap('#apply')
  await tap('#play')
  await page.waitForTimeout(2900)
  await tap('#play')
  console.log('loop', await state())
  assert.equal((await state())[0], '9')
  await tap('#loop')
  await tap('#reset')
  await tap('#forward')
  assert.equal((await state())[0], '10')
  await tap('#keyboard')
  assert.equal(await page.locator('#keys').isVisible(), false)
  await tap('#keyboard')
  await tap('#plus')
  await tap('#minus')
  await tap('#loop')
  await tap('#pick')
  await tap('[aria-label="第 11 小节"]')
  await tap('[aria-label="第 12 小节"]')
  assert.equal(await page.locator('.looped').count(), 2)
  await tap('#loop')
  await tap('#reset')
  await page.setViewportSize({ width: 820, height: 1180 })
  await page.waitForTimeout(500)
  assert.equal(await page.locator('.measure').count(), 60)
  await page.reload({ waitUntil: 'networkidle' })
  console.log('saved', await state())
  assert.equal((await state())[0], '11')
  await tap('#settings')
  await tap('#countIn')
  await tap('#panel h2 button')
  await tap('#play')
  await page.waitForSelector('#count')
  await tap('#play')
  await tap('#location')
  await page.locator('#start').selectOption('48')
  await tap('#apply')
  for (let i = 0; i < 6; i++) await tap('#next')
  assert.equal((await state())[0], '48')
  assert.ok((await state())[2].includes('E5'))
  await tap('#next')
  assert.ok((await state())[2].includes('C6'))
  await tap('#location')
  await page.locator('#start').selectOption('11')
  await tap('#apply')
  await page.waitForTimeout(450)
  await tap('#metro')
  await tap('#mix')
  await tap('#panel h2 button')
  await tap('#library')
  await tap('.song[aria-current=true]')
  const note = page
    .locator('.active')
    .locator('..')
    .locator('.vf-stavenote')
    .first()
  await note.scrollIntoViewIfNeeded()
  await page.waitForTimeout(400)
  const bb = await note.locator('.vf-notehead').first().boundingBox()
  await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2)
  console.log('hit', await state(), await page.locator('#notice').textContent())
  assert.match(await page.locator('#notice').textContent(), /右手/)
  assert.ok(await page.locator('#chords').isVisible())
  assert.ok(await page.locator('#fingering').isHidden())
  await tap('#library')
  await tap('.song[data-id="canon.musicxml"]')
  await page.waitForSelector('#fingering')
  const currentChord = page.locator('.chord[aria-current=true]')
  assert.equal(await currentChord.textContent(), 'C')
  await tap('#chords')
  assert.ok(await currentChord.isHidden())
  const finger = page.locator('.finger').first()
  await finger.waitFor()
  const fingerButton = page.locator('#fingering')
  assert.equal(await fingerButton.getAttribute('aria-pressed'), 'true')
  const chord = page.locator('.vf-stavenote.lit .vf-notehead').first()
  const tapChord = async () => {
    const box = await chord.boundingBox()
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
    return page.locator('#notice').textContent()
  }
  assert.match(await tapChord(), /C3（5 指）.*G3（2 指）.*E4（1 指）/)
  await tap('#fingering')
  assert.ok(await finger.isHidden())
  assert.equal(await tapChord(), '左手 · C3  G3  E4')
  await tap('#plus')
  assert.ok(await finger.isHidden())
  await page.reload({ waitUntil: 'networkidle' })
  await fingerButton.waitFor()
  assert.equal(await fingerButton.getAttribute('aria-pressed'), 'false')
  assert.ok(await finger.isHidden())
  assert.ok(await currentChord.isHidden())
  await tap('#play')
  await tap('#chords')
  assert.ok(await currentChord.isVisible())
  await tap('#fingering')
  assert.ok(await finger.isVisible())
  assert.equal((await state())[4], '暂停')
  await page.waitForFunction(
    () =>
      document.querySelector('.chord[aria-current=true]')?.textContent === 'G',
  )
  await currentChord.tap()
  assert.equal((await state())[4], '播放')
  const pos = (await state())[5]
  assert.equal(await page.locator('#keys .chord-key').count(), 3)
  assert.deepEqual(await page.locator('.chord-piano .down').allTextContents(), [
    'G',
    'B',
    'D',
  ])
  for (const [button, delay] of [
    ['#together', 0],
    ['#broken', 0.36],
  ]) {
    await page.evaluate(() => {
      window.sounds = []
    })
    await tap(button)
    await page.waitForFunction(() => window.sounds.length >= 3)
    const times = await page.evaluate(() => window.sounds.map(([t]) => t))
    assert.equal(times.length, 3)
    times.forEach((t, i) =>
      assert.ok(Math.abs(t - times[0] - i * delay) < 1e-5),
    )
  }
  await tap('#panel h2 button')
  assert.equal(await page.locator('.chord-key').count(), 0)
  assert.equal((await state())[5], pos)
  await tap('#forward')
  assert.equal(await currentChord.textContent(), 'Am')
  // Reading labels and rhythm practice are independent per-score settings.
  await tap('#reading')
  await tap('#notation [value="name"]')
  assert.ok((await page.locator('.reading-label').count()) > 100)
  await tap('#scope [value="tap"]')
  assert.equal(await page.locator('.reading-label').count(), 0)
  await tap('#scope [value="all"]')
  await tap('#notation [value="number"]')
  await tap('#reading-done')
  assert.ok((await page.locator('.reading-dot').count()) > 0)
  await tap('#rhythm')
  assert.match(await page.locator('.rhythm-title').textContent(), /第 2 小节/)
  await page.selectOption('#division', '4')
  assert.equal(await page.locator('.rhythm-grid span').count(), 16)
  await page.selectOption('#rhythm-click', 'grid')
  await tap('#one-bar')
  assert.equal(await page.locator('#loop span').textContent(), '2–2')
  await page.reload({ waitUntil: 'networkidle' })
  assert.ok(await page.locator('#rhythm-panel').isVisible())
  assert.equal(await page.locator('#division').inputValue(), '4')
  assert.equal(await page.locator('#rhythm-click').inputValue(), 'grid')
  assert.ok((await page.locator('.reading-dot').count()) > 0)
  await tap('#play')
  await page.waitForFunction(() => window.clicks.length >= 3)
  await tap('#play')
  const clicks = await page.evaluate(() => window.clicks)
  assert.ok(clicks[0][1] > clicks[1][1])
  assert.ok(Math.abs(clicks[1][0] - clicks[0][0] - 60 / 72 / 2) < 1e-4)
  await tap('#one-bar')
  await tap('#rhythm-close')
  assert.ok(await page.locator('#rhythm-panel').isHidden())
  await tap('#library')
  await tap('.song[data-id="for-river.musicxml"]')
  // The previous song's chord button stays visible during the new download.
  await page.waitForFunction(() => document.title.startsWith('For River'))
  assert.equal(
    await page.locator('#reading').getAttribute('aria-pressed'),
    'false',
  )
  await tap('#location')
  await page.selectOption('#start', '61')
  await tap('#apply')
  await tap('#rhythm')
  assert.match(await page.locator('.tuplet-hint').textContent(), /右手五连音/)
  assert.equal(await page.locator('.rhythm-grid span').count(), 14)
  console.log('PASS')
} finally {
  console.log(errors)
  await browser.close()
  server.httpServer.close()
  assert.equal(errors.length, 0)
}

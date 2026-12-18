// Build a private test catalog without touching scores/ or the deployable dist/.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, cpSync, writeFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { chromium, webkit } from 'playwright'
import { preview } from 'vite'
import { catalog } from './catalog.mjs'

const xml = (title, edition) => `<score-partwise version="4.0">
<work><work-title>${title}</work-title></work>
<movement-title>${edition}</movement-title>
<identification><creator type="composer">Test Composer</creator><creator type="arranger">示例编曲</creator></identification>
<part-list><score-part id="P"><part-name>Piano</part-name></score-part></part-list>
<part id="P"><measure number="1">
<attributes><divisions>1</divisions><key><fifths>2</fifths><mode>major</mode></key>
<time><beats>3</beats><beat-type>4</beat-type></time><staves>2</staves></attributes>
<direction><sound tempo="96"/></direction>
${[1, 0, 1]
  .map(
    (
      alter,
    ) => `<note><pitch><step>F</step><alter>${alter}</alter><octave>4</octave></pitch>
<duration>1</duration><type>quarter</type><staff>1</staff></note>`,
  )
  .join('')}
<backup><duration>3</duration></backup>
<note><pitch><step>D</step><octave>3</octave></pitch><duration>3</duration><type>half</type><dot/><staff>2</staff></note>
</measure></part></score-partwise>`
mkdirSync('test-results', { recursive: true })
const root = mkdtempSync(resolve('test-results/shelf-'))
const dir = join(root, 'scores')
let server, browser
try {
  for (const item of [
    'src',
    'public',
    'index.html',
    'vite.config.js',
    'scripts',
    'package.json',
  ])
    cpSync(item, join(root, item), { recursive: true })
  mkdirSync(dir)
  cpSync('scores/sky.musicxml', join(dir, 'sky.musicxml'))
  const first = join(dir, 'a.musicxml')
  writeFileSync(
    first,
    xml('三拍练习', '入门版').replace(
      '<duration>3</duration></backup>',
      '<duration>2</duration></backup>',
    ),
  )
  assert.throws(() => catalog(dir), /a.musicxml.*第 1 小节/)
  writeFileSync(first, xml('三拍练习', '入门版'))
  const second = join(dir, 'b.musicxml')
  const reviewed = xml('三拍练习', '中级版 · d’un été : L’après-midi').replace(
    '</identification>',
    `<miscellaneous>
      <miscellaneous-field name="pianolens-review:original"/>
      <miscellaneous-field name="pianolens-review:sample">第 1 小节</miscellaneous-field>
    </miscellaneous></identification>`,
  )
  writeFileSync(second, reviewed.replace('review:original', 'review:typo'))
  assert.throws(() => catalog(dir), /b.musicxml.*未知校准状态/)
  writeFileSync(second, reviewed.replace('第 1 小节', ''))
  assert.throws(() => catalog(dir), /b.musicxml.*校对范围/)
  writeFileSync(second, reviewed)
  assert.equal(catalog(dir).length, 3)
  execFileSync(
    process.execPath,
    [
      resolve('node_modules/vite/bin/vite.js'),
      'build',
      '--base=./',
      '--logLevel',
      'error',
    ],
    { cwd: root },
  )
  server = await preview({
    root,
    configFile: false,
    preview: { host: '127.0.0.1', port: 0 },
  })
  const url = 'http://127.0.0.1:' + server.httpServer.address().port + '/'
  browser = await (process.env.WK
    ? webkit.launch()
    : chromium.launch(process.env.CI ? {} : { channel: 'chrome' }))
  const page = await browser.newPage({
    viewport: { width: 820, height: 1180 },
    hasTouch: true,
  })
  page.setDefaultTimeout(6000)
  const errors = [],
    requests = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => {
    if (r.url().endsWith('.musicxml')) requests.push(r.url())
  })
  await page.addInitScript(() => {
    if (!localStorage.getItem('lens.song')) {
      localStorage.setItem('lens.song', JSON.stringify('sky.musicxml'))
      localStorage.setItem(
        'lens.v1.sky.musicxml',
        JSON.stringify({
          pos: 32,
          speed: 75,
          loop: [9, 12],
          zoom: 110,
          muted: [false, true],
        }),
      )
    }
  })
  const tap = (s) => page.locator(s).tap()
  const ready = async (title) => {
    await page.waitForFunction(
      (title) =>
        document.querySelector('h1').textContent === title &&
        !document.body.classList.contains('busy'),
      title,
    )
  }
  const open = () => tap('#library')
  const pick = (id) => tap('.song[data-id="' + id + '.musicxml"]')
  const text = (s) => page.locator(s).textContent()
  const search = (q) => page.locator('.find-song input').fill(q)
  const count = async (n) =>
    assert.equal(await page.locator('.song').count(), n)
  await page.goto(url)
  await ready('空之光')
  assert.equal(requests.length, 1)
  assert.equal(await text('#location strong'), '9')
  await page.evaluate(() => (window.reference = document.querySelector('main')))
  await tap('#play')
  await open()
  await count(3)
  const drawer = page.locator('#collection')
  await page.waitForFunction(
    () => document.querySelector('#collection').getBoundingClientRect().x === 0,
  )
  const bounds = await drawer.boundingBox()
  assert.equal(bounds.height, 1180)
  assert.ok(bounds.width < 820)
  const firstRow = '.song-row:has(.song[data-id="a.musicxml"])'
  assert.match(await text(firstRow + ' .song-meta'), /入门版/)
  const details = page.locator(firstRow + ' .song-details')
  assert.ok(await details.isHidden())
  await tap(firstRow + ' .song-info')
  assert.ok(await details.isVisible())
  assert.match(await details.textContent(), /示例编曲.*3\/4 拍.*96/)
  assert.equal(requests.length, 1)
  await tap(firstRow + ' .song-info')
  assert.ok(await details.isHidden())
  await page.touchscreen.tap(730, 220)
  assert.ok(await drawer.isHidden())
  await open()
  const filter = page.locator('.review-filter select')
  await filter.selectOption('original')
  await count(1)
  assert.match(
    await text('.song-reviews'),
    /原版音频校准.*官方样谱校对.*第 1 小节/,
  )
  await search('入门')
  await count(0)
  await search('')
  await filter.selectOption('unknown')
  await count(1)
  assert.equal(await text('.review-badge'), '未标注')
  await filter.selectOption('')
  await search('官方样谱')
  await count(1)
  await search('missing')
  await count(0)
  await search("d'un ete: l'apres")
  await count(1)
  await search('COMPOSER 入门')
  await count(1)
  await tap('.favorite')
  await search('')
  await tap('[data-view=saved]')
  await count(1)
  await pick('a')
  await ready('三拍练习')
  assert.ok(await page.locator('#chords').isHidden())
  assert.equal(
    await page.evaluate(
      () => window.reference === document.querySelector('main'),
    ),
    true,
  )
  assert.equal(requests.length, 2)
  assert.equal(await page.locator('#beats i').count(), 3)
  assert.equal(await text('#speed span'), '48 BPM')
  assert.equal(await text('#loop span'), '循环')
  assert.equal(await page.locator('#play').getAttribute('aria-label'), '播放')
  assert.equal(await page.locator('.down[aria-label="F♯4"]').count(), 1)
  assert.match(await text('#byline'), /入门版/)
  assert.ok((await page.locator('.vf-keysignature').count()) >= 2)
  await tap('#next')
  assert.equal(await page.locator('.down[aria-label="F4"]').count(), 1)
  await tap('#concert')
  await open()
  await tap('[data-view=recent]')
  await count(2)
  assert.equal(
    await page.locator('.song').first().getAttribute('data-id'),
    'a.musicxml',
  )
  await pick('sky')
  await ready('空之光')
  assert.equal(await text('#speed b'), '75%')
  assert.equal(await text('#zoom'), '110%')
  assert.equal(await text('#loop span'), '9–12')
  assert.equal(await page.locator('#lh').getAttribute('aria-pressed'), 'false')
  await page.reload()
  await ready('空之光')
  await open()
  await tap('[data-view=saved]')
  await count(1)
  await pick('a')
  await ready('三拍练习')
  assert.equal(await text('#speed b'), '100%')
  await page.route('**/b-*.musicxml', (route) => route.abort())
  await open()
  await pick('b')
  await page.waitForSelector('#notice:not([hidden])')
  assert.match(await text('#notice'), /加载失败/)
  assert.match(await text('#byline'), /入门版/)
  await page.unroute('**/b-*.musicxml')
  await page.goto(url + '#score=b')
  await page.waitForFunction(() =>
    document.querySelector('#byline').textContent.includes('中级版'),
  )
  assert.equal(await text('#speed b'), '50%')
  await page.goto(url)
  await page.reload()
  await ready('三拍练习')
  assert.match(await text('#byline'), /中级版/)
  assert.deepEqual(errors, [])
  console.log(
    'PASS: catalog validation, lazy loading, switching, search, favorites, per-edition progress and fallback',
  )
} finally {
  await browser?.close()
  server?.httpServer.close()
  rmSync(root, { recursive: true, force: true })
}

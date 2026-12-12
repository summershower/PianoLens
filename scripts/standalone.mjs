import { scoreFiles } from './catalog.mjs'
// Package the Vite build in one file for offline use on desktop browsers.
import { readFileSync, writeFileSync } from 'node:fs'
const read = (path) => readFileSync('dist/' + path, 'utf8')
const encode = (path, mime) =>
  'data:' + mime + ';base64,' + readFileSync('dist/' + path).toString('base64')
let html = read('index.html')
const js = read(html.match(/src="(\.\/assets\/[^"]+.js)"/)[1])
const scores = Object.fromEntries(
  scoreFiles('scores').map((id) => [id, readFileSync('scores/' + id, 'utf8')]),
)
const samples = {}
for (let m = 21; m <= 108; m += 3) {
  const name =
    ['C', '', '', 'Ds', '', '', 'Fs', '', '', 'A'][m % 12] +
    (Math.floor(m / 12) - 1)
  samples[m] = encode('piano/' + name + '.mp3', 'audio/mpeg')
}
html = html
  .replace(/<script type="module"[^>]*><\/script>/, '')
  .replace(
    /<link rel="stylesheet".*?href="([^"]+)">/,
    (_, src) => '<style>' + read(src) + '</style>',
  )
  .replaceAll('./lens.svg', encode('lens.svg', 'image/svg+xml'))
  .replace(
    '</body>',
    () =>
      '<script>window.pianoSamples=' +
      JSON.stringify(samples) +
      ';window.pianoScores=' +
      JSON.stringify(scores).replaceAll('<', '\\u003c') +
      '</script><script type="module">' +
      js.replace(/<\/script/gi, '<\\/script') +
      '</script></body>',
  )
writeFileSync(
  'PianoLens.html',
  html + '\n<!-- ' + read('credits.txt').replaceAll('--', '- -') + ' -->',
)

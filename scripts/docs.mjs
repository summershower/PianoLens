import { readFileSync, writeFileSync } from 'node:fs'
import { catalog } from './catalog.mjs'
import { reviewLabels } from '../src/core/reviews.ts'
const path = 'docs/scores.md'
const source = readFileSync(path, 'utf8')
const entries = catalog('scores')
const start = '<!-- catalog:start -->'
const end = '<!-- catalog:end -->'
const notes = source.slice(source.indexOf(end) + end.length)
if (
  !notes ||
  !source.includes(start) ||
  source.indexOf(end) <= source.indexOf(start) ||
  source.split(end).length !== 2
)
  throw Error('找不到曲目索引标记')
const anchors = Array.from(
  notes.matchAll(/<a name="([^"]+)"><\/a>/g),
  (m) => m[1],
)
const escape = (s) => s.replace(/[\\|[\]<>]/g, '\\$&').replace(/\s+/g, ' ')
const rows = entries.map((s) => {
  const id = s.id.slice(0, -'.musicxml'.length)
  const url = encodeURIComponent(id)
    .replaceAll('(', '%28')
    .replaceAll(')', '%29')
  const index = anchors.indexOf(id)
  const link = index < 0 ? '—' : '[记录](#' + url + ')'
  const review = s.reviews.map((r) => reviewLabels[r.type]).join('、')
  return {
    index: index < 0 ? Infinity : index,
    row: `| [${escape(s.title)}](https://summershower.github.io/PianoLens/#score=${url}) | ${escape(s.edition) || '—'} | ${s.measures} | ${s.bpm} | ${review} | ${link} |`,
  }
})
const table = [
  start,
  '',
  `共 ${rows.length} 首。点曲名打开播放器，点「记录」查看校谱依据和演奏提示。表中为起始速度，曲中可能变速。`,
  '',
  '| 曲目 | 版本 | 小节 | BPM | 校准状态 | 校谱 |',
  '| --- | --- | ---: | ---: | --- | --- |',
  ...rows.sort((a, b) => a.index - b.index).map((x) => x.row),
  '',
  end,
].join('\n')
const result = source.slice(0, source.indexOf(start)) + table + notes
if (process.argv.includes('--check')) {
  if (source !== result)
    throw Error('曲目索引有变化，请运行 npm run docs:generate')
} else writeFileSync(path, result)

import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { JSDOM } from 'jsdom'
import { parseScore } from '../src/core/music.ts'
import { reviewLabels } from '../src/core/reviews.ts'

function readReviews(doc) {
  const prefix = 'pianolens-review:'
  const fields = doc.querySelectorAll(
    'score-partwise > identification > miscellaneous > miscellaneous-field',
  )
  const reviews = []
  for (const field of fields) {
    const name = field.getAttribute('name') || ''
    if (!name.startsWith(prefix)) continue
    const type = name.slice(prefix.length)
    if (!Object.hasOwn(reviewLabels, type) || type === 'unknown')
      throw Error('未知校准状态 ' + type)
    if (
      reviews.some(
        (r) => r.type === type || r.type === 'score' || type === 'score',
      )
    )
      throw Error('校准状态重复或与仅谱面校对冲突')
    const detail = field.textContent.trim()
    if (type === 'sample' && !detail) throw Error('请注明官方样谱的校对范围')
    reviews.push({ type, detail })
  }
  return reviews.length ? reviews : [{ type: 'unknown', detail: '' }]
}

function scoreFiles(dir) {
  return readdirSync(dir, { withFileTypes: true })
    .filter(
      (file) =>
        file.isFile() &&
        !file.name.startsWith('.') &&
        file.name.endsWith('.musicxml'),
    )
    .map((file) => file.name)
    .sort()
}

// The same checks run in development and CI.
// Keep only lightweight metadata in the web bundle.
export function catalog(dir) {
  const files = scoreFiles(dir)
  const seen = new Set()
  return files.map((id) => {
    try {
      const normalized = id.normalize('NFC').toLowerCase()
      if (seen.has(normalized))
        throw Error('文件名重复，请为版本使用不同的代号')
      seen.add(normalized)
      if (/[?#%\\]/.test(id)) throw Error('文件名不能包含 ? # % 或反斜杠')
      const xml = readFileSync(join(dir, id), 'utf8')
      const { window } = new JSDOM(xml, { contentType: 'application/xml' })
      try {
        const s = parseScore(window.document, id)
        const first = s.bars[0]
        return {
          id,
          title: s.title,
          reviews: readReviews(window.document),
          composer: s.composer,
          arranger: s.arranger,
          edition: s.edition,
          measures: s.bars.length,
          seconds: s.seconds,
          bpm: first.bpm,
          pulseSymbol: first.pulseSymbol,
          meter: first.beats + '/' + first.unit,
          tonality: first.tonality,
        }
      } finally {
        window.close()
      }
    } catch (error) {
      throw new Error(id + ' — ' + error.message, { cause: error })
    }
  })
}

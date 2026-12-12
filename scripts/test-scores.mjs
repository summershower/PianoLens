import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { parseScore } from '../src/music.js'

function read(id, measures) {
  const source = readFileSync(
    new URL('../scores/' + id + '.musicxml', import.meta.url),
    'utf8',
  )
  const { window } = new JSDOM(source, { contentType: 'application/xml' })
  try {
    const score = parseScore(window.document, id)
    assert.equal(score.bars.length, measures)
    assert.ok(
      score.notes.every(
        (n) => n.t >= 0 && n.t < n.end && n.end <= score.length + 1e-7,
      ),
    )
    console.log(score.title, measures, score.notes.length)
    return score
  } finally {
    window.close()
  }
}
const hanabi = read('hanabi', 55)
const bar = hanabi.bars[16]
assert.equal(bar.voices.length, 3)
const triplet = bar.events[1].filter((e) => e.triplet)
assert.equal(triplet.length, 3)
assert.equal(triplet[0].t, bar.start + 2)
assert.equal(
  triplet.reduce((sum, e) => sum + e.len, 0),
  2,
)
assert.deepEqual(
  hanabi.bars[21].changes[1].map((c) => c.clef),
  ['treble', 'bass'],
)
assert.deepEqual(
  hanabi.bars.filter((b) => b.tempo).map((b) => b.tempo),
  [74, 80, 75, 80, 74],
)

// Explicitly cancel the key signature for D minor, then restore F sharp.
const dMinor = hanabi.bars[25].events[0]
assert.deepEqual(
  dMinor[0].pitches.map((p) => p.midi),
  [65, 69, 74],
)
assert.equal(dMinor[0].pitches[0].acc, 'natural')
assert.equal(dMinor[3].pitches[0].acc, 'sharp')

const gekka = read('gekka', 33)
assert.equal(gekka.times[0], 4)
assert.equal(gekka.bars[0].bpm, 76)
assert.equal(gekka.composer, '佐々木淳')
assert.equal(gekka.notes.filter((n) => n.t === 11 && n.midi === 73).length, 1)
for (const i of [6, 16]) {
  const half = gekka.bars[i - 1].start + 2
  assert.ok(gekka.bars[i - 1].events[0].some((e) => e.t === half && e.tied))
  assert.ok(!gekka.notes.some((n) => n.h === 0 && n.t === half))
}
assert.equal(gekka.bars[22].events[0][1].pitches[0].acc, 'natural')
assert.equal(gekka.bars[22].events[0][1].pitches[0].midi, 86)

const otouto = read('otouto', 25)
assert.equal(otouto.bars[0].bpm, 65)
assert.deepEqual(
  [16, 17, 18].map(
    (i) =>
      otouto.bars[i - 1].events[1].find((e) => e.t === 4 * (i - 1) + 2)
        .pitches[0].midi,
  ),
  [45, 44, 43],
)
assert.equal(otouto.notes.find((n) => n.h === 1 && n.t === 71.5).end, 74)
assert.equal(otouto.bars[7].clefs[0], 'bass')
assert.equal(otouto.bars[9].clefs[0], 'treble')
assert.equal(otouto.notes.find((n) => n.h === 0 && n.t === 82.5).end, 85.5)

const prelude = read('we-are-not-alone', 60)
assert.equal(prelude.length, 180)
assert.equal(prelude.bars[20].events[1][2].len, 1)
assert.ok(
  prelude.bars
    .slice(-3)
    .every((b) =>
      b.events.flat().every((e) => e.measureRest && e.len === 3 && !e.dot),
    ),
)
assert.equal(prelude.bars[4].bpm, 80)
assert.deepEqual(
  prelude.bars[2].events[0].map((e) => [e.t, e.len]),
  [
    [6, 0.125],
    [6.125, 2.875],
  ],
)
assert.equal(prelude.notes.at(-1).end, 171)

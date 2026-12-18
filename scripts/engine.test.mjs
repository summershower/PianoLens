import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { parseScore } from '../src/core/music.ts'
import { createLayout } from '../src/renderer/layout.ts'
import { timeline, noteCursor } from '../src/audio/scheduler.ts'
import { Samples, budget } from '../src/audio/samples.ts'
import {
  normalize,
  backup,
  importPlan,
  applyPlan,
  resetPlan,
  songKey,
} from '../src/storage/preferences.ts'

test('legacy preferences, corrupt fields and incompatible schema', () => {
  const p = normalize(
    {
      speed: 75,
      muted: null,
      volume: [NaN, 45],
      loop: [1, 999],
      pos: 100,
      reading: 'name',
      follow: 'no',
    },
    20,
    100,
  )
  assert.deepEqual(p.muted, [false, false])
  assert.deepEqual(p.volume, [90, 45])
  assert.equal(p.loop, null)
  assert.equal(p.follow, true)
  assert.equal(p.speed, 75)
  assert.equal(p.pos, 0)
  assert.equal(p.reading, 'name')
  assert.equal(normalize({ version: 9, speed: 100 }, 20).speed, 50)
})
test('versioned backup only changes known pieces and rolls back a failed write', () => {
  const dom = new JSDOM('', { url: 'https://example.org' })
  const storage = (globalThis.localStorage = dom.window.localStorage)
  try {
    const entries = [
      { id: 'one', measures: 8 },
      { id: 'two', measures: 4 },
    ]
    storage.setItem('other', 'keep')
    storage.setItem(songKey('one'), '{"speed":65}')
    storage.setItem('lens.favorites', '["one"]')
    const json = JSON.stringify(backup(entries))
    applyPlan(resetPlan(entries))
    assert.equal(storage.length, 1)
    storage.setItem('lens.favorites', '["two"]')
    applyPlan(importPlan(json, entries).changes)
    const result = backup(entries)
    assert.equal(result.songs.one.speed, 65)
    assert.deepEqual(result.favorites, ['one', 'two'])
    assert.throws(() =>
      importPlan('{"format":"PianoLens","version":8}', entries),
    )
    assert.throws(() =>
      applyPlan(
        new Map([
          ['other', null],
          ['tooBig', 'x'.repeat(5000001)],
        ]),
      ),
    )
    assert.equal(storage.getItem('other'), 'keep')
  } finally {
    dom.window.close()
    delete globalThis.localStorage
  }
})
test('layout has independent notation state and shared voice/staff events', () => {
  const dom = new JSDOM(readFileSync('scores/sky.musicxml', 'utf8'), {
    contentType: 'application/xml',
  })
  const score = parseScore(dom.window.document, 'sky')
  const layout = createLayout(score)
  const bar = layout.bars[0]
  const e = bar.voices[0].list[0]
  assert.equal(e.bar, bar)
  assert.ok(bar.events[e.h].includes(e))
  bar.row = {}
  e.el = {}
  assert.ok(!('row' in score.bars[0]))
  assert.ok(!('el' in score.bars[0].voices[0].list[0]))
  dom.window.close()
})
test('ordered lookahead handles seeks, sustains, boundary attacks, and restarts', () => {
  const index = timeline({
    time: (t) => t,
    notes: [
      [4, 5],
      [1, 3],
      [2, 4],
      [0, 2],
      [3, 5],
      [0, 7],
    ].map(([t, end]) => ({ t, end, midi: t + 60 })),
  })
  for (let loop = 0; loop < 2; loop++) {
    const cursor = noteCursor(index, 2, 4)
    assert.deepEqual(cursor.upcoming(3), [60, 61, 62])
    const attacks = []
    for (const until of [2.5, 3, 3.5, 4, 5])
      cursor.range(until, (n, t) => attacks.push([n.midi, t]))
    assert.deepEqual(attacks, [
      [60, 2],
      [61, 2],
      [62, 2],
      [63, 3],
    ])
  }
})
test('decoded sample cache evicts the least recently used entries', async (t) => {
  t.mock.method(
    globalThis,
    'fetch',
    async () => new Response(new Uint8Array([1])),
  )
  const ctx = {
    decodeAudioData: async () => ({ numberOfChannels: 2, length: budget / 16 }),
  }
  const samples = new Samples()
  await samples.warm(ctx, [21, 24])
  samples.nearest(21)
  await samples.warm(ctx, [36])
  assert.equal(samples.bytes, budget)
  assert.equal(samples.nearest(24).root, 21)
  assert.equal(samples.nearest(36).root, 36)
})

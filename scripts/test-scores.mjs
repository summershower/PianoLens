import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { gridTicks, rhythmBlocks } from '../src/core/rhythm.ts'
import { reading, ledger } from '../src/core/reading.ts'
import { parseScore } from '../src/core/music.ts'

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
const otoutoKeys = (t, h) =>
  otouto.notes.filter((n) => n.t === t && n.h === h).map((n) => n.midi)
assert.deepEqual(otoutoKeys(9, 1), [46])
// The upper-register pickups last an eighth, twice as long as the opening one.
assert.equal(otouto.times[0], 0.75)
for (const start of [36, 44]) {
  const pickup = otouto.notes.find((n) => n.h === 0 && n.t === start + 0.5)
  assert.equal(pickup.midi, 70)
  assert.equal(pickup.end, start + 1)
  assert.deepEqual(otoutoKeys(start + 1, 0), [82])
}
assert.deepEqual(otoutoKeys(47, 1), [55])
assert.deepEqual(otoutoKeys(47.5, 1), [60])
assert.deepEqual(otoutoKeys(82.5, 1), [46, 58])
assert.deepEqual(otoutoKeys(91, 0), [67, 79])
// Piano Solo, Disc 1 track 21. Times are relative to the first audible note.
for (const [t, seconds] of [
  [9, 7.82],
  [36.5, 33.3],
  [44.5, 40.74],
  [48.75, 44.64],
  [52, 47.68],
  [71.5, 65.72],
  [74, 67.54],
  [82.5, 75.48],
  [85.5, 77.7],
  [91, 82.94],
  [96, 87.92],
]) {
  assert.ok(Math.abs(otouto.time(t) - otouto.time(0.75) - seconds) < 0.1)
  assert.ok(Math.abs(otouto.beat(otouto.time(t)) - t) < 1e-7)
}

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

const rainy = read('rainy-morning', 19)
assert.equal(rainy.length, 57)
assert.equal(rainy.bars[0].bpm, 44)
assert.equal(rainy.bpmAt(0.5), 79)
assert.equal(rainy.notes.find((n) => n.t === 2.5).end, 6)
assert.equal(rainy.bars[8].events[0].filter((e) => e.triplet).length, 3)
const run = rainy.bars[11].events[0]
assert.deepEqual(
  run.filter((e) => e.triplet).map((e) => e.pitches[0].midi),
  [84, 87, 90, 93, 96, 99],
)
assert.equal(run[3].pitches[0].acc, 'natural')
assert.equal(run[6].pitches.length, 0)
assert.equal(run[6].len, 1)
assert.equal(rainy.bars[12].bpm, 90)
assert.deepEqual(
  rainy.notes
    .filter((n) => n.h === 1 && n.t >= 36 && n.t % 3 === 0)
    .map((n) => n.midi),
  [30, 42, 44, 44, 46, 46, 70],
)
// The octave-shift stop follows the final chord, so it still needs the line.
assert.equal(rainy.bars.at(-1).oct[0], 1)
assert.deepEqual(
  rainy.bars.at(-1).events[0][0].pitches.map((p) => [p.key, p.midi]),
  [
    ['e/4', 77],
    ['g/4', 80],
    ['b/4', 84],
    ['e/5', 89],
  ],
)

const nuvole = read('nuvole-bianche', 102)
assert.equal(nuvole.length, 596)
assert.deepEqual(
  nuvole.bars
    .filter((b) => b.tempo)
    .map((b) => [b.idx + 1, b.beats, b.unit, b.bpm]),
  [
    [1, 4, 4, 40],
    [5, 12, 8, 78],
    [13, 12, 8, 80],
    [21, 12, 8, 84],
    [43, 12, 8, 94],
    [51, 12, 8, 96],
    [60, 4, 4, 40],
    [64, 12, 8, 78],
    [72, 12, 8, 80],
    [80, 12, 8, 90],
    [88, 12, 8, 96],
    [97, 12, 8, 88],
  ],
)
assert.equal(nuvole.bars[4].seconds, 24)
assert.equal(nuvole.bars[4].quarterBpm, 117)
for (const b of nuvole.bars) {
  assert.equal(b.pulses, 4)
  for (let i = 0; i < b.pulses; i++) {
    const t = b.start + i * b.pulseLength
    assert.ok(Math.abs(nuvole.time(t) - b.seconds - (i * 60) / b.bpm) < 1e-7)
    assert.ok(Math.abs(nuvole.beat(nuvole.time(t)) - t) < 1e-7)
  }
}
const rightAt = (measure, offset = 0) =>
  nuvole.notes.filter(
    (n) => !n.h && n.t === nuvole.bars[measure - 1].start + offset,
  )
assert.deepEqual(
  rightAt(28).map((n) => n.midi),
  [70],
) // the A flat is tied in
assert.equal(rightAt(31).length, 0)
assert.deepEqual(
  rightAt(33).map((n) => n.midi),
  [68],
)
assert.deepEqual(
  rightAt(51).map((n) => [n.midi, n.end - n.t]),
  [[80, 1.5]],
)
assert.deepEqual(
  rightAt(53, 1.5).map((n) => n.midi),
  [68],
)
assert.equal(nuvole.bars[57].dynamic.cursor, 5.5)
assert.equal(nuvole.bars[57].wedge.end, 5.5)
for (const number of [59, 96]) {
  const start = nuvole.bars[number - 1].start
  assert.equal(
    nuvole.notes.filter((n) => n.t < start && n.end === start + 6).length,
    2,
  )
  assert.ok(!nuvole.times.some((t) => t >= start && t < start + 6))
}
assert.equal(nuvole.notes.at(-1).end, nuvole.length)

const truth = read('the-truth-that-you-leave', 115)
assert.equal(truth.length, 460)
assert.deepEqual(
  truth.bars.filter((b) => b.tempo).map((b) => [b.idx + 1, b.bpm]),
  [
    [1, 127],
    [113, 119],
    [114, 96],
    [115, 77],
  ],
)
assert.deepEqual(
  truth.bars[55].events[0].flatMap((e) => e.pitches.map((p) => p.midi)),
  [74, 72, 70, 69],
)
assert.equal(truth.bars[58].events[0].at(-1).pitches.length, 0)
// The second pass through the segno ends after bar 55.
const passage = (start) =>
  truth.notes
    .filter((n) => n.t >= start && n.t < start + 15 * 4)
    .map((n) => [n.t - start, n.end - start, n.h, n.midi])
assert.deepEqual(passage(72 * 4), passage(40 * 4))
assert.equal(truth.bars[86].fifths, -2)
assert.equal(truth.bars[87].fifths, 0)
assert.deepEqual(
  truth.bars[87].events[0].slice(0, 8).map((e) => [e.pitches[0].midi, e.len]),
  [67, 69, 71, 72, 74, 76, 77, 79].map((midi) => [midi, 0.25]),
)
assert.equal(truth.bars.at(-1).oct[0], 1)
assert.deepEqual(
  truth.bars.at(-1).events[0].map((e) => e.pitches[0].midi),
  [76, 81, 83, 84, 86, 88, 93, 95, 96],
)
// Release held notes before the other hand strikes the same key.
const release = new Map()
for (const note of [...truth.notes].sort((a, b) => a.t - b.t)) {
  assert.ok((release.get(note.midi) ?? 0) <= note.t)
  release.set(note.midi, note.end)
}

const endTheme = read('end-theme', 45)
assert.equal(endTheme.length, 155)
assert.deepEqual(
  endTheme.bars
    .filter((bar, i, bars) => !i || bar.beats !== bars[i - 1].beats)
    .map((bar) => [bar.idx + 1, bar.beats, bar.unit]),
  [
    [1, 2, 4],
    [2, 4, 4],
    [10, 2, 4],
    [11, 3, 4],
    [32, 4, 4],
  ],
)
assert.deepEqual(
  endTheme.bars.filter((bar) => bar.oct[0]).map((bar) => bar.idx + 1),
  [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 45],
)
assert.deepEqual(
  endTheme.bars.at(-1).events[0][0].pitches.map((p) => p.midi),
  [79, 88],
)
assert.ok(Math.abs(endTheme.bars[31].seconds - 104.5) < 0.2)
assert.ok(Math.abs(endTheme.seconds - 164) < 1)
for (const bar of [3, 33]) {
  const secondBeat = endTheme.bars[bar - 1].start + 1
  assert.deepEqual(
    endTheme.notes
      .filter((n) => n.h === 0 && n.t === secondBeat)
      .map((n) => n.midi),
    [74, 79, 86],
  )
}
// In bar 29 F5 strikes again while A5 and C6 continue ringing.
const restrike = endTheme.bars[28].start
assert.deepEqual(
  endTheme.notes.filter((n) => n.t === restrike).map((n) => n.midi),
  [77],
)
for (const key of [81, 84])
  assert.ok(
    endTheme.notes.some(
      (n) => n.midi === key && n.t < restrike && n.end === restrike + 2,
    ),
  )
// At the handoff, the right hand sustains G5 but releases B4 for the left.
const handoff = endTheme.bars[22].start
assert.deepEqual(
  endTheme.notes
    .filter((n) => n.midi === 71 && n.t >= handoff && n.t < handoff + 3)
    .map((n) => [n.h, n.t - handoff, n.end - handoff]),
  [
    [0, 0, 1],
    [1, 1, 2],
  ],
)
assert.ok(
  endTheme.notes.some(
    (n) => n.midi === 79 && n.t === handoff && n.end === handoff + 2,
  ),
)

const comptine = read('comptine-dun-autre-ete', 53)
assert.equal(comptine.length, 212)
assert.equal(comptine.bars[0].bpm, 100)
assert.ok(comptine.bars.slice(0, 4).every((b) => b.events[0][0].measureRest))
assert.equal(comptine.notes.find((n) => n.h === 0).t, 16.5)
const pitchesAtBar = (number, hand) =>
  comptine.bars[number - 1].events[hand].map((e) =>
    e.pitches.map((p) => p.midi),
  )
assert.deepEqual(pitchesAtBar(1, 1).slice(0, 4), [
  [52, 64],
  [59],
  [55, 64],
  [59],
])
// In the reprise only the right hand moves up an octave.
for (let i = 5; i <= 27; i++) {
  assert.deepEqual(pitchesAtBar(i + 24, 1), pitchesAtBar(i, 1))
  assert.deepEqual(
    pitchesAtBar(i + 24, 0),
    pitchesAtBar(i, 0).map((chord) => chord.map((n) => n + 12)),
  )
}
for (const number of [21, 22, 23, 24, 45, 46, 47, 48]) {
  const [right, left] = comptine.bars[number - 1].events
  assert.equal(right.length, 16)
  assert.ok(right.every((e) => e.len === 0.25))
  assert.ok(left.every((e, i) => e.t === right[2 * i].t))
}
assert.equal(comptine.bars[27].events[0].at(-1).len, 0.5)
assert.deepEqual(pitchesAtBar(52, 0).slice(-2), [[93], [91]])
assert.deepEqual(pitchesAtBar(53, 0), [[79, 83, 88]])
assert.deepEqual(pitchesAtBar(53, 1), [[52, 59, 64]])
assert.ok(comptine.bars.at(-1).events[0][0].fermata)

// Elapsed seconds from the opening attack, including changes inside a bar.
for (const [score, anchors] of [
  [
    rainy,
    [
      [1, 0.5, 0.68],
      [9, 0, 19.6],
      [13, 0, 28.14],
      [19, 0, 39.66],
    ],
  ],
  [
    truth,
    [
      [25, 0, 45.35],
      [88, 0, 164.44],
      [115, 1.5, 217.34],
      [115, 3, 218.32],
    ],
  ],
  [
    endTheme,
    [
      [9, 2, 33.86],
      [29, 0, 93.18],
      [35, 1.5, 117.3],
      [45, 0, 158.56],
    ],
  ],
  [
    comptine,
    [
      [29, 0, 68.2],
      [37, 0, 88.7],
      [52, 3, 127.5],
      [52, 3.75, 129.76],
      [53, 0, 131.22],
    ],
  ],
]) {
  for (const [bar, offset, seconds] of anchors) {
    const t = score.bars[bar - 1].start + offset
    assert.ok(
      Math.abs(score.time(t) - seconds) < 0.1,
      score.title + ' bar ' + bar,
    )
    assert.ok(Math.abs(score.beat(score.time(t)) - t) < 1e-7)
  }
}

const passacaglia = read('passacaglia', 74)
assert.equal(passacaglia.bars[0].bpm, 130)
assert.equal(passacaglia.notes.find((n) => n.h === 0).t, 8)
assert.ok(Math.abs(passacaglia.seconds - 141) < 0.2)
assert.deepEqual(
  passacaglia.bars.slice(42, 48).map((b) => b.oct[0]),
  [2, 2, 1, 1, 0, 0],
)
assert.deepEqual(
  passacaglia.bars[42].events[0].map((e) => e.pitches[0].midi),
  [96, 108, 95, 107, 93, 105, 91, 103],
)
// At the end of the octave descent both hands reach A3. Only one attacks.
const shared = passacaglia.bars[47].start + 3
assert.deepEqual(
  passacaglia.notes.filter((n) => n.t === shared).map((n) => [n.h, n.midi]),
  [[1, 57]],
)
assert.ok(
  passacaglia.bars.slice(66).every((b) => {
    const bass = b.events[1]
    return (
      bass.length === 1 &&
      bass[0].pitches[1].midi - bass[0].pitches[0].midi === 12
    )
  }),
)
assert.deepEqual(
  passacaglia.bars.slice(-3).map((b) => b.bpm),
  [93, 63, 56],
)

const river = read('for-river', 118)
assert.equal(river.arranger, 'Quellatalo Nin · r383')
assert.equal(river.length, 256)
assert.equal(river.notes.length, 1515)
assert.deepEqual(
  river.bars
    .filter((b, i, bars) => !i || b.beats !== bars[i - 1].beats)
    .map((b) => [b.idx + 1, b.beats, b.unit]),
  [
    [1, 2, 4],
    [71, 3, 4],
    [81, 2, 4],
    [90, 3, 4],
    [100, 2, 4],
  ],
)
const quintuplet = river.bars[60].events[0].filter((e) => e.tuplet === 5)
assert.equal(quintuplet.length, 5)
assert.equal(quintuplet[0].t, river.bars[60].start + 1)
assert.ok(quintuplet.every((e) => e.len === 0.2))
assert.equal(quintuplet.at(-1).t + 0.2, river.bars[61].start)
assert.equal(river.bars[78].events[0].filter((e) => e.tupletStart).length, 6)
// Changing speed inside a bar must keep seeking and note attacks in sync.
for (const t of river.times)
  assert.ok(Math.abs(river.beat(river.time(t)) - t) < 1e-7)
for (const [number, videoSeconds] of [
  [14, 30.24],
  [50, 120.66],
  [71, 170.44],
  [90, 230.88],
  [100, 271.18],
]) {
  assert.ok(
    Math.abs(river.bars[number - 1].seconds + 9.16 - videoSeconds) < 0.2,
  )
}
const hold = river.bars[114].start + 1.5
assert.ok(Math.abs(river.time(hold + 0.5) - river.time(hold) - 3.28) < 0.01)
assert.ok(river.bpmAt(hold) < river.bpmAt(hold - 0.25))
assert.ok(Math.abs(river.seconds - 310.5) < 0.1)
assert.deepEqual(
  river.notes.filter((n) => n.end === river.length).map((n) => [n.midi, n.t]),
  [
    [34, 252],
    [46, 252],
  ],
)

// The five Yiruma arrangements use shared keys, pickup notes and ornaments.
const love = read('love-me', 70)
const doYou = read('do-you', 60)
const kiss = read('kiss-the-rain', 68)
const flows = read('river-flows-in-you', 46)
const may = read('may-be', 98)
for (const score of [love, doYou, kiss, flows, may]) {
  assert.match(score.composer, /Yiruma/)
  const releases = new Map()
  for (const n of [...score.notes].sort((a, b) => a.t - b.t)) {
    assert.ok(
      (releases.get(n.midi) ?? 0) <= n.t + 1e-7,
      score.title + ' — overlapping key ' + n.midi + ' at ' + n.t,
    )
    releases.set(n.midi, n.end)
    assert.ok(Math.abs(score.beat(score.time(n.t)) - n.t) < 1e-7)
  }
}
assert.deepEqual(
  love.bars.filter((b) => b.beats === 3).map((b) => b.idx + 1),
  [9, 42],
)
assert.deepEqual(
  love.bars[12].events[0].filter((e) => e.triplet).map((e) => e.len),
  [2 / 3, 1, 1 / 3],
)
const turn = love.bars[28]
assert.deepEqual(
  turn.events[0].slice(0, 5).map((e) => e.t - turn.start),
  [0, 1 / 16, 2 / 16, 3 / 16, 4 / 16],
)
assert.equal(turn.events[0][5].t, turn.start + 1.5)
assert.equal(doYou.bars[8].endClefs[1], 'treble')
assert.equal(doYou.bars[9].clefs[1], 'bass')
assert.equal(doYou.bars[18].events[0].filter((e) => e.triplet).length, 3)
assert.equal(kiss.bars[0].beats, 4)
assert.equal(kiss.bars[0].length, 1)
assert.equal(kiss.times[0], 0.25)
assert.equal(kiss.bars[1].start, 1)
assert.equal(kiss.notes[0].midi, 75)
assert.equal(kiss.bars[55].key, 'Ab')
assert.equal(kiss.bars[56].key, 'A')
assert.deepEqual(
  kiss.bars.slice(-2).map((b) => b.beats),
  [3, 4],
)
// CD 1 of STOMP MUSIC's original-recording compilation. Times are relative
// to the first attack, excluding any leading written rest in the score.
for (const [score, initial, anchors] of [
  [
    love,
    64,
    [
      [10, 30.9],
      [29, 92.02],
      [62, 198.16],
      [70, 230],
    ],
  ],
  [
    doYou,
    57,
    [
      [9, 31.42],
      [42, 162.12],
      [58, 226.6],
      [60, 237.88],
    ],
  ],
  [
    kiss,
    58,
    [
      [2, 0.78],
      [10, 32.28],
      [49, 174.16],
      [57, 203.1],
      [68, 247.76],
    ],
  ],
  [
    flows,
    64,
    [
      [5, 15.06],
      [30, 102.74],
      [38, 129.48],
      [46, 167.5],
    ],
  ],
  [
    may,
    75,
    [
      [2, 1.2],
      [55, 120.24],
      [82, 182.96],
      [88, 195.52],
      [90, 199.84],
      [98, 224.87],
    ],
  ],
]) {
  assert.equal(score.bars[0].bpm, initial)
  const first = score.time(score.times[0])
  for (const [measure, seconds] of anchors) {
    const when = score.bars[measure - 1].seconds - first
    assert.ok(Math.abs(when - seconds) < 0.12, score.title + ' bar ' + measure)
  }
}
const atBeat = (score, bar, beat, hand) =>
  score.notes
    .filter((n) => n.t === score.bars[bar - 1].start + beat && n.h === hand)
    .map((n) => n.midi)
    .sort((a, b) => a - b)
for (const i of [29, 62]) assert.deepEqual(atBeat(love, i, 2, 0), [76, 84])
assert.deepEqual(atBeat(doYou, 57, 0, 0), [72, 76, 84])
assert.deepEqual(atBeat(kiss, 49, 3, 0), [67, 80])
assert.deepEqual(atBeat(flows, 40, 0, 0), [57, 61, 69])
assert.deepEqual(atBeat(may, 88, 0, 1), [49])
assert.deepEqual(atBeat(may, 97, 3.5, 0), [92])
for (const [score, measure, beat, length] of [
  [may, 54, 1.5, 3.16],
  [doYou, 57, 3.5, 1.98],
  [flows, 45, 3, 3.6],
]) {
  const t = score.bars[measure - 1].start + beat
  const next = score.times.find((v) => v > t)
  assert.ok(Math.abs(score.time(next) - score.time(t) - length) < 0.06)
}
assert.ok(
  flows.bars[9].events[0].some((e) => e.grace && e.pitches.length === 2),
)
const flowsRun = flows.bars[30].events[0]
assert.equal(flowsRun[8].ornaments.length, 2)
assert.equal(flowsRun[9].t, flows.bars[30].start + 1.75)
const mayTheme = (i) =>
  may.bars[i - 1].events[0].map((e) => e.pitches.map((p) => p.midi))
assert.deepEqual(mayTheme(2), mayTheme(20))
assert.deepEqual(mayTheme(2), mayTheme(55))
assert.ok(may.bars[69].events[1][0].measureRest)
assert.equal(may.bars[97].events[0][0].pitches[0].midi, 97)

const canon = read('canon', 93)
assert.equal(canon.arranger, 'George Winston')
assert.equal(hanabi.hasFingering, false)
assert.equal(canon.hasFingering, true)
for (const bar of canon.bars) {
  for (const staff of bar.events) {
    // Check a chord across voices, skipping notes which are still ringing.
    const attacks = new Map()
    for (const e of staff) {
      for (const pitch of e.pitches) {
        if (pitch.tied) {
          assert.equal(pitch.finger, undefined)
          continue
        }
        if (e.tremolo) {
          assert.equal(pitch.finger, '4-3-2-1')
          continue
        }
        assert.match(pitch.finger, /^[1-5]$/)
        if (!attacks.has(e.t)) attacks.set(e.t, new Set())
        const fingers = attacks.get(e.t)
        assert.ok(
          !fingers.has(pitch.finger),
          '指法冲突，第 ' + (bar.idx + 1) + ' 小节',
        )
        fingers.add(pitch.finger)
      }
    }
  }
}
assert.deepEqual(
  canon.bars[0].events[1][0].pitches.map((p) => p.finger),
  ['5', '2', '1'],
)
assert.deepEqual(
  canon.bars[4].events[0][0].pitches.map((p) => p.finger),
  ['1', '3', '5'],
)
assert.equal(canon.bars[0].bpm, 72)
assert.equal(canon.bars[0].tonality, 'C 大调')
// Hal Leonard, December, p. 31. The first four bars have only one
// right-hand attack, middle C on the third beat of measure 3.
const opening = canon.notes.filter((n) => n.t < 16)
assert.deepEqual(
  opening.filter((n) => !n.h).map((n) => [n.t, n.midi]),
  [[10, 60]],
)
assert.deepEqual(
  opening.filter((n) => !n.t).map((n) => n.midi),
  [48, 55, 64],
)
assert.equal(canon.bars[0].dyn, 'mp')
for (const i of [9, 10, 11, 12, 13]) {
  const bar = canon.bars[i - 1]
  const thirdBeat = canon.notes.filter((n) => !n.h && n.t === bar.start + 2)
  assert.ok(thirdBeat.some((n) => n.end === bar.start + 4))
  assert.ok(thirdBeat.some((n) => n.end === bar.start + 3))
}
const sustained = canon.notes.filter(
  (n) => n.h === 0 && n.t >= 56 && n.t < 60 && n.end - n.t === 2,
)
assert.deepEqual(
  sustained.map((n) => n.midi),
  [77, 76],
)
assert.deepEqual(
  canon.notes.filter((n) => n.t === 63 && !n.h).map((n) => n.midi),
  [65, 72],
)
for (const i of [78, 82]) {
  const bar = canon.bars[i - 1]
  assert.ok(
    bar.events[0].some(
      (e) =>
        e.t === bar.start + 3 &&
        e.pitches.some((p) => p.midi === 70 && p.acc === 'flat'),
    ),
  )
}
const canonNotes = (measure, hand) => {
  const { start } = canon.bars[measure - 1]
  return canon.notes.filter(
    (n) => n.h === hand && n.t >= start && n.t < start + 4,
  )
}
assert.deepEqual(
  canonNotes(19, 0)
    .filter((n) => n.end - n.t === 2)
    .map((n) => n.midi),
  [69, 67],
)
for (const i of [49, 50, 51, 52]) {
  const bass = canonNotes(i, 1).filter((n) => n.end - n.t === 2)
  assert.equal(bass.length, 4)
  for (const [low, high] of [bass.slice(0, 2), bass.slice(2)]) {
    assert.equal(high.midi - low.midi, 12)
    assert.equal(high.t, low.t)
  }
}
for (const bar of canon.bars.slice(84, 92)) {
  const tremolos = bar.events[0].filter((e) => e.tremolo)
  assert.equal(tremolos.length, 2)
  for (const e of tremolos) {
    assert.equal(e.tremolo, 3)
    const hits = canon.notes.filter(
      (n) => !n.h && n.t >= e.t && n.t < e.t + e.len,
    )
    assert.equal(hits.length, e.len * 8)
    hits.forEach((n, i) => {
      assert.equal(n.midi, e.pitches[0].midi)
      assert.equal(n.t, e.t + i / 8)
      assert.equal(n.end, e.t + (i + 1) / 8)
      assert.ok(canon.times.includes(n.t))
    })
  }
}
assert.deepEqual(
  canon.bars[84].events[0].map((e) => e.pitches[0].midi),
  [76, 74],
)
for (const [measure, from, to] of [
  [88, 71, 76],
  [91, 67, 69],
]) {
  const hits = canonNotes(measure, 0)
  assert.equal(hits.length, 32)
  assert.deepEqual(
    hits.slice(-4).map((n) => n.midi),
    [from, from, to, to],
  )
  assert.equal(hits.at(-2).t, canon.bars[measure].start - 0.25)
}
const ending = canonNotes(92, 0)
assert.equal(ending.length, 29)
assert.equal(ending.at(-1).midi, 71)
assert.equal(ending.at(-1).end - ending.at(-1).t, 0.5)
assert.equal(canon.bpmAt(canon.bars[91].start + 2), 34)
assert.equal(canon.notes.filter((n) => n.t >= canon.bars[92].start).length, 4)

// Harmonic analysis is separate from the original performance.
for (const [song, count, unmarked = []] of [
  [read('sky', 60), 65, [8]],
  [hanabi, 96],
  [gekka, 63, [1]],
  [otouto, 45],
  [prelude, 60, [5, 14, 51, 56, 58, 59, 60]],
  [rainy, 19],
  [nuvole, 130],
  [truth, 125],
  [endTheme, 80, [1]],
  [passacaglia, 74],
  [river, 121],
  [love, 92, [9, 42]],
  [doYou, 99],
  [kiss, 85],
  [may, 119, [1]],
  [comptine, 53],
  [flows, 88],
  [canon, 194],
]) {
  assert.equal(song.hasChords, true)
  const symbols = song.bars.flatMap((b) => b.harmonies)
  assert.equal(symbols.length, count)
  assert.deepEqual(
    song.bars.filter((bar) => !bar.harmonies.length).map((bar) => bar.idx + 1),
    unmarked,
  )
  for (const bar of song.bars) {
    const ticks = gridTicks(bar)
    assert.equal(ticks.filter((tick) => tick.beat).length, bar.pulses)
    for (const e of bar.events.flat()) {
      if (e.grace || !e.pitches.length) continue
      const onset = e.t + e.len - e.writtenLength
      assert.ok(
        ticks.some((tick) => Math.abs(tick.t - onset) < 1e-6),
        song.id + ' 第 ' + (bar.idx + 1) + ' 小节网格漏掉落键',
      )
    }
    for (const [index, chord] of bar.harmonies.entries()) {
      const until = bar.harmonies[index + 1]?.t ?? bar.start + bar.length
      const sounding = song.notes.filter(
        (n) => n.t < until - 1e-6 && n.end > chord.t + 1e-6,
      )
      assert.ok(sounding.length, song.id + ' 休止段不应标和弦')
      if (!chord.implied)
        for (const n of chord.notes)
          assert.ok(
            sounding.some((p) => p.midi % 12 === n.pc),
            song.id + ' 第 ' + (bar.idx + 1) + ' 小节缺少 ' + n.name,
          )
      const keys = chord.notes.map((n) => n.midi)
      assert.deepEqual(
        keys,
        [...new Set(keys)].sort((a, b) => a - b),
      )
      assert.ok(keys.every((m) => m >= 48 && m < 72))
    }
  }
}
assert.deepEqual(
  endTheme.bars[1].harmonies.map((h) => [h.t, h.symbol]),
  [
    [2, 'Am'],
    [3, 'Em'],
    [4, 'F'],
  ],
)
assert.equal(kiss.bars[0].harmonies[0].t, 0.25)
assert.equal(kiss.bars[1].harmonies[0].symbol, 'A♭add9')
assert.equal(kiss.bars[57].harmonies[0].symbol, 'Aadd9')
assert.deepEqual(
  rainy.bars[11].harmonies[0].notes.map((n) => n.name),
  ['B♯', 'D♯', 'F♯', 'A'],
)
assert.deepEqual(
  doYou.bars[13].harmonies[1].notes.map((n) => n.name),
  ['E', 'F', 'G♯', 'B♯', 'D'],
)
assert.equal(otouto.bars[24].harmonies[0].implied, true)
assert.deepEqual(
  comptine.bars.slice(0, 4).map((b) => b.harmonies[0].symbol),
  ['Em', 'G/D', 'Bm/D', 'D'],
)
assert.deepEqual(
  comptine.bars[1].harmonies[0].notes.map((n) => n.midi),
  [50, 55, 59],
)
assert.deepEqual(
  flows.bars[0].harmonies.map((c) => c.symbol),
  ['F♯m', 'Dsus2'],
)
assert.deepEqual(
  flows.bars[6].harmonies[1].notes.map((n) => n.name),
  ['D', 'E', 'A', 'C♯'],
)
assert.deepEqual(
  canon.bars[15].harmonies.map((c) => [c.t, c.symbol]),
  [
    [60, 'Dm7/F'],
    [62, 'Gsus4'],
    [63, 'G7'],
  ],
)
assert.deepEqual(
  canon.bars[77].harmonies[1].notes.map((n) => n.name),
  ['E', 'G', 'B♭', 'C'],
)

// Written spelling, clef changes, signatures and relative-major numbered notation.
const ab = { step: 'A', alter: -1, octave: 4, key: 'a/4' }
assert.equal(reading(ab, kiss.bars[1], 'name').text, 'A♭4')
assert.equal(reading(ab, kiss.bars[1], 'fixed').text, '♭La')
assert.equal(reading(ab, kiss.bars[1], 'number').text, '1')
assert.equal(reading({ ...ab, alter: 0 }, kiss.bars[1], 'number').text, '♯1')
assert.equal(reading({ ...ab, alter: 0 }, kiss.bars[57], 'number').text, '1')
assert.equal(
  reading({ ...ab, alter: 0 }, passacaglia.bars[0], 'number').text,
  '6',
)
assert.equal(ledger({ step: 'C', key: 'c/4' }, 'treble'), true)
assert.equal(ledger({ step: 'D', key: 'd/4' }, 'treble'), false)
assert.equal(ledger({ step: 'C', key: 'c/4' }, 'bass'), true)
assert.equal(ledger({ step: 'F', key: 'f/2' }, 'bass'), false)
assert.equal(ledger({ step: 'E', key: 'e/2' }, 'bass'), true)
assert.equal(ledger({ ...ab, key: 'a/5' }, 'treble'), true)
assert.equal(gridTicks(kiss.bars[0])[0].label, '4')
assert.equal(gridTicks(nuvole.bars[4]).length, 12)
assert.equal(gridTicks(hanabi.bars[16], 4).length, 16)
assert.equal(gridTicks(river.bars[60]).at(-1).parts, 10)
assert.equal(gridTicks(river.bars[91])[0].parts, 24)
assert.equal(rhythmBlocks(canon, canon.bars[84])[0].length, 32)
assert.ok(
  rhythmBlocks(flows, flows.bars[1])
    .flat()
    .some((n) => n.tied),
)
assert.deepEqual(rhythmBlocks(gekka, gekka.bars[0]), [[], []])
assert.ok(
  rhythmBlocks(flows, flows.bars[9])[0].some((n) => n.keys.length === 2),
)

const paomo = read('paomo', 72)
assert.equal(paomo.arranger, '鸠玖')
assert.equal(paomo.bars[0].tonality, 'F 大调')
assert.equal(paomo.bars[0].bpm, 75)
assert.equal(paomo.time(paomo.notes[0].t), 2)
assert.ok(Math.abs(paomo.seconds - 230.4) < 0.01)
// Tan8 29801 starts about 1.51 seconds into the written rests.
for (const [bar, seconds] of [
  [2, 1.69],
  [26, 78.49],
  [40, 123.29],
  [56, 174.49],
  [72, 225.69],
]) {
  assert.ok(Math.abs(paomo.bars[bar - 1].seconds - 1.51 - seconds) < 0.03)
}
const paomoKeys = (bar, offset, hand) =>
  paomo.notes
    .filter((n) => n.t === paomo.bars[bar - 1].start + offset && n.h === hand)
    .map((n) => n.midi)
assert.deepEqual(paomoKeys(19, 3, 1), [60, 64, 67])
assert.deepEqual(paomoKeys(41, 1.5, 1), [45, 49, 52, 57])
assert.deepEqual(paomoKeys(44, 0.75, 0), [77, 81])
assert.deepEqual(paomoKeys(44, 1, 0), [])
assert.deepEqual(paomoKeys(56, 0, 0), [76, 85])
assert.deepEqual(paomoKeys(72, 0, 1), [53, 60])
assert.deepEqual(paomoKeys(25, 0, 0), [57, 60, 63])
assert.deepEqual(paomoKeys(41, 0, 1), [43, 46, 50, 55])

const tianheihei = read('tianheihei', 85)
assert.equal(tianheihei.arranger, '冰岛的雨季')
assert.equal(tianheihei.bars[0].tonality, 'Ab 大调')
assert.ok(Math.abs(tianheihei.seconds - 208.746) < 0.01)
// The first piano attack is 0.49 s into Tan8 3173.
for (const [bar, beat, bpm, seconds] of [
  [1, 0, 95, 0.49],
  [33, 0, 105, 81.33],
  [40, 0, 95, 97.33],
  [41, 0, 105, 99.86],
  [65, 0, 95, 154.72],
  [74, 3, 88, 179.35],
  [76, 3, 80, 184.8],
  [79, 0, 95, 191.55],
  [85, 0, 95, 206.71],
]) {
  const t = tianheihei.bars[bar - 1].start + beat
  assert.equal(tianheihei.bpmAt(t), bpm)
  assert.ok(Math.abs(tianheihei.time(t) + 0.49 - seconds) < 0.05)
}
const tianKeys = (bar, beat, hand) =>
  tianheihei.notes
    .filter(
      (n) => n.t === tianheihei.bars[bar - 1].start + beat && n.h === hand,
    )
    .map((n) => n.midi)
assert.deepEqual(tianKeys(51, 2.625, 0), [87])
assert.deepEqual(tianKeys(52, 1.875, 0), [72])
assert.deepEqual(tianKeys(64, 0, 0), [])
assert.deepEqual(tianKeys(64, 2, 1), [63])
assert.deepEqual(tianKeys(79, 0, 0), [87])
assert.deepEqual(tianKeys(79, 2.5, 1), [71])
assert.deepEqual(tianKeys(85, 0, 1), [75, 80, 82, 87])

const summer = read('summer', 54)
assert.equal(summer.composer, '久石让')
assert.equal(summer.bars[0].tonality, 'D 大调')
assert.equal(summer.bars[0].bpm, 90)
assert.ok(Math.abs(summer.seconds - 152.31) < 0.02)
// Universal's ENCORE track starts with about 1.07 s of silence.
for (const [bar, beat, seconds] of [
  [1, 0, 1.073],
  [4, 3, 11.005],
  [13, 0, 33.0],
  [24, 0, 62.433],
  [28, 0, 73.149],
  [36, 0, 94.266],
  [40, 0, 104.976],
  [47, 0, 123.774],
  [53, 2, 141.314],
  [53, 2.75, 141.868],
  [53, 3.5, 142.431],
  [54, 0, 143.19],
]) {
  const t = summer.bars[bar - 1].start + beat
  assert.ok(Math.abs(summer.time(t) + 1.073 - seconds) < 0.05)
  assert.ok(Math.abs(summer.beat(summer.time(t)) - t) < 1e-7)
}
for (const bar of [11, 19, 38, 46]) {
  const group = summer.bars[bar - 1].events[0].filter((e) => e.triplet)
  assert.equal(group.length, 3)
  assert.equal(group[0].t, summer.bars[bar - 1].start + 3)
}
for (const bar of [29, 31]) {
  const t = summer.bars[bar - 1].start + 2
  assert.deepEqual(
    summer.notes.filter((n) => n.h && n.t === t).map((n) => n.midi),
    [60, 62, 67],
  )
}
assert.deepEqual(
  summer.notes.filter((n) => n.end === summer.length).map((n) => n.midi),
  [57, 62, 64, 66, 26, 38],
)

const mariage = read('mariage-d-amour', 42)
assert.equal(mariage.composer, 'Paul de Senneville')
assert.equal(mariage.bars[0].tonality, 'G 小调')
assert.equal(mariage.bars[0].bpm, 72)
assert.deepEqual(
  mariage.bars.slice(25, 31).map((b) => [b.beats, b.unit]),
  [
    [4, 4],
    [3, 4],
    [7, 8],
    [6, 8],
    [12, 8],
    [9, 8],
  ],
)
for (const bar of [14, 23, 38, 40]) {
  assert.deepEqual(
    mariage.notes
      .filter((n) => !n.h && n.t === mariage.bars[bar - 1].start)
      .map((n) => n.midi),
    [82, 94],
  )
}
for (const [bar, beat, seconds] of [
  [5, 1.5, 12.946],
  [6, 0, 15.205],
  [14, 0, 47.322],
  [26, 0, 90.998],
  [29, 2.25, 101],
  [38, 0, 133.791],
  [41, 4.25, 150.443],
  [42, 0, 150.892],
  [42, 2.5, 152.528],
]) {
  const t = mariage.bars[bar - 1].start + beat
  assert.ok(Math.abs(mariage.time(t) + 0.13 - seconds) < 0.03)
  assert.ok(Math.abs(mariage.beat(mariage.time(t)) - t) < 1e-7)
}
assert.ok(Math.abs(mariage.seconds - 160.81) < 0.02)

const croatian = read('croatian-rhapsody', 84)
assert.equal(croatian.composer, 'Tonči Huljić')
assert.equal(croatian.bars[0].bpm, 96)
assert.equal(croatian.bars[54].tonality, 'C 小调')
assert.equal(croatian.bars[55].tonality, 'C# 小调')
assert.equal(croatian.notes[0].t, 4)
assert.equal(croatian.bars[35].clefs[0], 'bass')
assert.equal(croatian.bars[36].clefs[0], 'treble')
for (const [bar, pitches] of [
  [2, [86, 91]],
  [22, [87]],
  [35, [84, 87, 96]],
  [36, [48]],
  [37, [60]],
  [56, [75, 80]],
]) {
  assert.deepEqual(
    croatian.notes
      .filter((n) => !n.h && n.t === croatian.bars[bar - 1].start)
      .map((n) => n.midi),
    pitches,
  )
}
for (const [bar, beat, seconds] of [
  [2, 0, 2.948],
  [6, 0, 12.951],
  [35, 0, 85.451],
  [56, 0, 137.961],
  [72, 0, 177.995],
  [83, 3, 207.528],
]) {
  const t = croatian.bars[bar - 1].start + beat
  assert.ok(Math.abs(croatian.time(t) + 0.455 - seconds) < 0.02)
  assert.ok(Math.abs(croatian.beat(croatian.time(t)) - t) < 1e-7)
}
assert.deepEqual(
  croatian.notes
    .filter((n) => n.end === croatian.length && n.t === 331)
    .map((n) => n.midi),
  [85, 88, 97, 25, 37],
)

const flower = read('flower-dance', 105)
assert.equal(flower.bars[0].tonality, 'G# 小调')
assert.equal(flower.bars[0].bpm, 80)
assert.equal(flower.bars[8].bpm, 100)
assert.ok(Math.abs(flower.seconds - 259.271) < 0.01)
for (const [bar, beat, seconds] of [
  [4, 0, 11.988],
  [9, 0, 26.59],
  [52, 0, 129.79],
  [72, 0, 177.79],
  [98, 0, 240.189],
  [100, 0, 245.058],
  [102, 0, 250.206],
  [104, 0, 255.998],
  [105, 3.5, 261.845],
]) {
  const t = flower.bars[bar - 1].start + beat
  assert.ok(Math.abs(flower.time(t) + 2.963 - seconds) < 0.02)
  assert.ok(Math.abs(flower.beat(flower.time(t)) - t) < 1e-7)
}
for (const bar of [11, 27, 35]) {
  const group = flower.bars[bar - 1].events[0].filter((e) => e.triplet)
  assert.equal(group.length, 3)
  assert.equal(
    group.reduce((sum, e) => sum + e.len, 0),
    0.5,
  )
}
for (const [bar, beat, right, left] of [
  [5, 3, [92], [68]],
  [16, 1, [80], [68]],
  [72, 0, [56], [44]],
  [80, 0, [56], [44]],
  [100, 0.5, [83, 87], [63, 73]],
  [103, 3, [90], [68]],
]) {
  const t = flower.bars[bar - 1].start + beat
  for (const [h, pitches] of [right, left].entries()) {
    assert.deepEqual(
      flower.notes.filter((n) => n.h === h && n.t === t).map((n) => n.midi),
      pitches,
    )
  }
}
const flowerKeys = flower.notes.map((n) => [n.t, n.midi].join('/'))
assert.equal(new Set(flowerKeys).size, flowerKeys.length)

const mia = read('mia-and-sebastians-theme', 56)
assert.equal(mia.composer, 'Justin Hurwitz')
assert.equal(mia.bars[0].tonality, 'F# 小调')
assert.equal(mia.bars[0].bpm, 57)
assert.deepEqual(
  mia.bars.slice(35, 38).map((b) => b.beats),
  [4, 2, 3],
)
assert.ok(Math.abs(mia.seconds - 97.526) < 0.01)
for (const [bar, beat, seconds] of [
  [1, 1.5, 1.871],
  [9, 0, 20.194],
  [17, 0, 36.926],
  [29, 0, 60.47],
  [36, 0, 71.07],
  [38, 0, 74.015],
  [42, 2, 78.6],
  [50, 0, 86.41],
  [54, 0, 91.67],
  [55, 0, 93.09],
  [56, 0, 94.105],
  [56, 1, 94.74],
]) {
  const t = mia.bars[bar - 1].start + beat
  assert.ok(Math.abs(mia.time(t) + 0.424 - seconds) < 0.01)
  assert.ok(Math.abs(mia.beat(mia.time(t)) - t) < 1e-7)
}
for (const [bar, pitches] of [
  [1, [61, 45]],
  [9, [61, 73, 45]],
  [38, [85, 30, 42]],
  [56, [86, 89, 93, 98, 38, 45, 50]],
]) {
  assert.deepEqual(
    mia.notes.filter((n) => n.t === mia.bars[bar - 1].start).map((n) => n.midi),
    pitches,
  )
}
assert.ok(mia.notes.every((n) => n.end <= mia.bars[55].start + 1))

const heikozen = read('heikozen', 33)
assert.equal(heikozen.composer, 'さユり')
assert.equal(heikozen.arranger, 'Bomb & Kou')
assert.deepEqual(heikozen.bars[0].clefs, ['treble', 'treble'])
assert.equal(heikozen.bars[4].clefs[1], 'bass')
assert.deepEqual(
  [1, 10, 18].map((n) => [
    heikozen.bars[n - 1].fifths,
    heikozen.bars[n - 1].bpm,
  ]),
  [
    [-4, 88],
    [-5, 107],
    [-4, 107],
  ],
)
assert.ok(
  Math.abs(heikozen.seconds - ((9 * 240) / 88 + (24 * 240) / 107)) < 1e-7,
)
const cascade = heikozen.bars[16]
assert.deepEqual(
  cascade.events[0].filter((e) => e.tupletStart).map((e) => e.tuplet),
  [3, 3, 3, 5, 5, 5],
)
const quintuplets = cascade.events[0].filter((e) => e.tuplet === 5)
assert.equal(quintuplets.length, 15)
assert.ok(
  quintuplets.every((e) => e.type === '64th' && Math.abs(e.len - 0.05) < 1e-8),
)
assert.equal(quintuplets[0].t, cascade.start + 3)
assert.equal(cascade.events[0].at(-1).t, cascade.start + 3.75)
assert.deepEqual(
  heikozen.bars[15].events[1].map((e) => e.pitches[0].midi),
  Array.from({ length: 32 }, (_, i) => (i % 2 ? 42 : 30)),
)
for (const [n, beat, before, after] of [
  [29, 2.75, 84, 60],
  [32, 2, 80, 61],
]) {
  const b = heikozen.bars[n - 1]
  assert.equal(b.octaveStop[0], b.start + beat)
  const j = b.events[0].findIndex((e) => e.t === b.octaveStop[0])
  assert.equal(b.events[0][j - 1].pitches[0].midi, before)
  assert.equal(b.events[0][j].pitches[0].midi, after)
}

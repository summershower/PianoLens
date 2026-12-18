import type { Bar, Score } from './model'
export interface Block {
  from: number
  to: number
  tied: boolean
  next: boolean
  keys: number[]
  lane: number
  el?: HTMLElement
}
const epsilon = 1e-6
const divisions = [2, 3, 4, 5, 6, 8, 10, 12, 15, 16, 20, 24]

// Keep ornaments on the timeline without turning a grace note into a beat.
// A tuplet and straight notes may coexist on different staves.
function subdivision(bar: Bar, start: number, length: number) {
  const fractions: number[] = []
  let minimum = bar.unit === 8 && bar.pulseLength === 1.5 ? 3 : 2
  for (const staff of bar.events) {
    for (const e of staff) {
      if (e.grace) continue
      const end = e.t + e.len
      const at = end - e.writtenLength
      if (at >= start + length - epsilon || end <= start + epsilon) continue
      if (e.tremolo)
        minimum = Math.max(minimum, Math.round(length * 2 ** e.tremolo))
      for (const t of [at, end]) {
        const f = (t - start) / length
        if (f > epsilon && f < 1 - epsilon) fractions.push(f)
      }
    }
  }
  return (
    divisions.find(
      (n) =>
        n >= minimum &&
        (bar.pulseLength !== 1.5 || n % 3 === 0) &&
        fractions.every((f) => Math.abs(n * f - Math.round(n * f)) < epsilon),
    ) || minimum
  )
}

// Times are in quarters, shared by the visual grid and the audio scheduler.
export function gridTicks(bar: Bar, division = 0) {
  const ticks = []
  const pickup = Math.max(
    0,
    Math.round(((bar.beats * 4) / bar.unit - bar.length) / bar.pulseLength),
  )
  for (let i = 0; i < bar.pulses; i++) {
    const start = bar.start + i * bar.pulseLength
    const length = Math.min(bar.pulseLength, bar.start + bar.length - start)
    const n = division || subdivision(bar, start, length)
    for (let j = 0; j < n; j++) {
      ticks.push({
        t: start + (length * j) / n,
        beat: !j,
        accent: !i && !j && !pickup,
        label: !j
          ? String(i + 1 + pickup)
          : n === 2
            ? '&'
            : n === 4
              ? ['', 'e', '&', 'a'][j]
              : '·',
        parts: n,
      })
    }
  }
  return ticks
}

// Audio notes already merge ties and expand tremolos. A chord played as one
// gesture shares a block, while different release times get separate lanes.
export function rhythmBlocks(score: Score, bar: Bar) {
  const start = bar.start,
    end = start + bar.length
  const blocks: Block[][] = [[], []]
  for (const n of score.notes) {
    if (n.end <= start + epsilon || n.t >= end - epsilon) continue
    const list = blocks[n.h]
    const from = Math.max(start, n.t),
      to = Math.min(end, n.end)
    const tied = n.t < start - epsilon
    const next = n.end > end + epsilon
    const existing = list.find(
      (b) =>
        b.from === from && b.to === to && b.tied === tied && b.next === next,
    )
    if (existing) existing.keys.push(n.midi)
    else list.push({ from, to, tied, next, lane: 0, keys: [n.midi] })
  }
  for (const list of blocks) {
    const ends: number[] = []
    list.sort((a, b) => a.from - b.from || b.to - a.to)
    for (const b of list) {
      let lane = 0
      while (ends[lane] > b.from + epsilon) lane++
      ends[lane] = b.to
      b.lane = lane
    }
  }
  return blocks
}

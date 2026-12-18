import type { Note, Score } from '../core/model'

export type TimedNote = Note & { at: number; until: number }
export function lowerBound<T>(
  list: T[],
  time: number,
  at: (item: T) => number,
) {
  let lo = 0,
    hi = list.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (at(list[mid]) < time - 1e-8) lo = mid + 1
    else hi = mid
  }
  return lo
}
// Prefix maxima keep sustains crossing a seek or loop boundary in the search.
export function timeline(score: Score) {
  let latest = 0
  const notes = score.notes
    .map((n) => ({ ...n, at: score.time(n.t), until: score.time(n.end) }))
    .sort((a, b) => a.at - b.at)
  const ends = notes.map((n) => (latest = Math.max(latest, n.until)))
  return {
    notes,
    seek: (from: number) => lowerBound(ends, from + 2e-8, (v) => v),
  }
}
export function noteCursor(
  index: ReturnType<typeof timeline>,
  origin: number,
  end: number,
) {
  let position = index.seek(origin)
  let ahead = position
  return {
    range: (to: number, emit: (n: TimedNote, at: number) => void) => {
      while (position < index.notes.length) {
        const n = index.notes[position]
        if (n.at >= Math.min(end, to) - 1e-8) break
        position++
        if (n.until > origin + 1e-8) emit(n, Math.max(origin, n.at))
      }
    },
    upcoming: (to: number) => {
      const keys: number[] = []
      while (ahead < index.notes.length) {
        const n = index.notes[ahead]
        if (n.at >= Math.min(end, to) - 1e-8) break
        ahead++
        if (n.until > origin + 1e-8) keys.push(n.midi)
      }
      return keys
    },
  }
}

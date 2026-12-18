import type { Score, Entry } from '../core/model'

const flags = {
  concert: false,
  metro: false,
  countIn: false,
  keyboard: true,
  fingering: true,
  chords: true,
  rhythm: false,
  subdivide: false,
  follow: true,
}
export interface Preferences extends Record<keyof typeof flags, boolean> {
  version: 1
  pos: number
  measure: number
  openedAt: number
  speed: number
  zoom: number
  volume: [number, number]
  muted: [boolean, boolean]
  loop: [number, number] | null
  reading: 'off' | 'name' | 'fixed' | 'number'
  scope: 'all' | 'ledger' | 'altered' | 'tap'
  division: 0 | 2 | 3 | 4 | 5 | 6 | 8
  labels: 0 | 1 | 2 | 3
}
export const songKey = (id: string) => 'lens.v1.' + id
let warned = false
function warn() {
  if (!warned) window.dispatchEvent(new Event('storage-unavailable'))
  warned = true
}
export function read(key: string): unknown {
  let raw
  try {
    raw = localStorage.getItem(key)
  } catch {
    warn()
  }
  try {
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}
export function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    warn()
  }
}
const object = (x: unknown): x is Record<string, unknown> =>
  !!x && typeof x === 'object' && !Array.isArray(x)
const range = (x: unknown, min: number, max: number, fallback: number) =>
  typeof x === 'number' && x >= min && x <= max ? x : fallback
function choice<const T extends readonly (number | string)[]>(
  x: unknown,
  opts: T,
): T[number] {
  return opts.find((v) => v === x) ?? opts[0]
}
// Unversioned releases used the same keys. Rebuild from known fields only.
export function normalize(
  data: unknown,
  measures: number,
  length = Number.MAX_SAFE_INTEGER,
): Preferences {
  const d =
    object(data) && (data.version == null || data.version === 1) ? data : {}
  const v = Array.isArray(d.volume) ? d.volume : []
  const m = Array.isArray(d.muted) ? d.muted : []
  const loop = d.loop
  const pos = range(d.pos, 0, length, 0)
  const p: Preferences = {
    ...flags,
    version: 1,
    pos: pos < length ? pos : 0,
    measure: Number.isInteger(d.measure) ? range(d.measure, 1, measures, 0) : 0,
    openedAt: range(d.openedAt, 0, Number.MAX_SAFE_INTEGER, 0),
    speed: range(d.speed, 10, 150, 50),
    zoom: range(d.zoom, 70, 170, 100),
    volume: [range(v[0], 0, 100, 90), range(v[1], 0, 100, 85)],
    muted: [m[0] === true, m[1] === true && m[0] !== true],
    reading: choice(d.reading, ['off', 'name', 'fixed', 'number']),
    scope: choice(d.scope, ['all', 'ledger', 'altered', 'tap']),
    division: choice(d.division, [0, 2, 3, 4, 5, 6, 8]),
    labels: choice(d.labels, [0, 1, 2, 3]),
    loop:
      Array.isArray(loop) &&
      loop.length === 2 &&
      loop.every(Number.isInteger) &&
      loop[0] >= 1 &&
      loop[0] <= loop[1] &&
      loop[1] <= measures
        ? [loop[0], loop[1]]
        : null,
  }
  for (const key of Object.keys(flags) as (keyof typeof flags)[]) {
    const value = d[key]
    if (typeof value === 'boolean') p[key] = value
  }
  return p
}
export const preferences = (s: Score) =>
  normalize(read(songKey(s.id)), s.bars.length, s.length)
type Catalog = Pick<Entry, 'id' | 'measures'>[]
export function backup(entries: Catalog) {
  const songs: Record<string, Preferences> = {}
  for (const s of entries) {
    const data = read(songKey(s.id))
    if (object(data)) songs[s.id] = normalize(data, s.measures)
  }
  const favorites = read('lens.favorites')
  return {
    format: 'PianoLens',
    version: 1,
    songs,
    favorites: entries
      .filter((s) => Array.isArray(favorites) && favorites.includes(s.id))
      .map((s) => s.id),
    last: read('lens.song'),
  }
}
export function importPlan(raw: string, entries: Catalog) {
  const data: unknown = JSON.parse(raw)
  if (
    !object(data) ||
    data.format !== 'PianoLens' ||
    data.version !== 1 ||
    !object(data.songs) ||
    !Array.isArray(data.favorites)
  )
    throw Error('备份格式或版本不支持')
  const changes = new Map<string, unknown>()
  const favorites = new Set(backup(entries).favorites)
  let added = 0,
    records = 0
  for (const { id, measures } of entries) {
    if (data.favorites.includes(id) && !favorites.has(id)) {
      favorites.add(id)
      added++
    }
    const saved = data.songs[id]
    if (saved !== undefined) {
      if (!object(saved) || saved.version !== 1) throw Error('练习记录损坏')
      changes.set(songKey(id), normalize(saved, measures))
      records++
    }
    if (data.last === id) changes.set('lens.song', id)
  }
  if (added) changes.set('lens.favorites', [...favorites])
  return { changes, records, added }
}
export function resetPlan(entries: Catalog) {
  return new Map(
    [...entries.map((s) => songKey(s.id)), 'lens.song', 'lens.favorites'].map(
      (k) => [k, null],
    ),
  )
}
export function applyPlan(changes: Map<string, unknown>) {
  const old = new Map<string, string | null>()
  try {
    for (const [k, v] of changes) {
      const previous = localStorage.getItem(k)
      if (v === null) localStorage.removeItem(k)
      else localStorage.setItem(k, JSON.stringify(v))
      old.set(k, previous)
    }
  } catch (error) {
    for (const [k, v] of [...old].reverse())
      if (v === null) localStorage.removeItem(k)
      else localStorage.setItem(k, v)
    throw error
  }
}

import type { StaveNote } from 'vexflow'
import type { Bar, ScoreEvent, PartVoice, Harmony, Score } from '../core/model'

export interface DrawnEvent extends ScoreEvent {
  bar: DrawnBar
  ornaments: DrawnEvent[]
  vf: StaveNote
  x: number
  el: SVGElement | null
}
export interface DrawnBar extends Bar {
  events: DrawnEvent[][]
  voices: (Omit<PartVoice, 'list'> & { list: DrawnEvent[] })[]
  harmonies: (Harmony & { button: HTMLButtonElement })[]
  coords: [number, number][]
  x: number
  w: number
  row: HTMLElement
  hit: HTMLButtonElement
}
export interface Layout {
  bars: DrawnBar[]
  hasFingering: boolean
  hasChords: boolean
}
// Only the renderer owns these mutable copies. Preserve event identity across
// the voice, staff and ornament lists, without cloning immutable pitch data.
export function createLayout(score: Score): Layout {
  const bars = score.bars.map((source) => {
    const bar = {
      ...source,
      harmonies: source.harmonies.map((h) => ({ ...h })),
    } as DrawnBar
    const events = new Map<ScoreEvent, DrawnEvent>()
    bar.events = source.events.map((staff) =>
      staff.map((e) => {
        const copy = {
          ...e,
          bar,
          ornaments: e.ornaments.map((o) => events.get(o)!),
        } as DrawnEvent
        events.set(e, copy)
        return copy
      }),
    )
    bar.voices = source.voices.map((v) => ({
      ...v,
      list: v.list.map((e) => events.get(e)!),
    }))
    return bar
  })
  return { bars, hasChords: score.hasChords, hasFingering: score.hasFingering }
}

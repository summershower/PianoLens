import type { readHarmony } from './chords'
import type { reviewLabels } from './reviews'
export type Harmony = ReturnType<typeof readHarmony>
export type Review = { type: keyof typeof reviewLabels; detail: string }
export interface Credits {
  composer: string
  arranger: string
  edition: string
}
export interface Entry extends Credits {
  id: string
  url: string
  title: string
  measures: number
  seconds: number
  bpm: number
  meter: string
  pulseSymbol: string
  tonality: string
  reviews: Review[]
}
export interface Pitch {
  step: string
  alter: number
  octave: number
  finger?: string
  midi: number
  tie: boolean
  tied: boolean
  key: string
  acc: string | null
}
export interface ScoreEvent {
  h: number
  voice: string
  grace: boolean
  ornaments: ScoreEvent[]
  triplet: boolean
  tuplet: number
  tupletStart?: boolean
  measureRest: boolean
  hiddenRest: boolean
  tenuto: boolean
  writtenLength: number
  t: number
  len: number
  bar: Bar
  pitches: Pitch[]
  type: string
  dot: boolean
  fermata: boolean
  tremolo: number
  arp: boolean
  tie: boolean
  tied: boolean
  dyn: string
  clef: string
  newClef?: string
}
export interface PartVoice {
  id: string
  h: number
  list: ScoreEvent[]
  length: number
  graces: ScoreEvent[]
}
export interface Bar {
  idx: number
  start: number
  seconds: number
  events: ScoreEvent[][]
  voices: PartVoice[]
  directions: { words: string; cursor: number; below: boolean }[]
  harmonies: Harmony[]
  clefs: string[]
  oct: number[]
  octaveStop: (number | undefined)[]
  changes: { t: number; clef: string }[][]
  line?: string
  words?: string
  tempo?: number
  dynamic?: { dyn: string; cursor: number }
  wedge?: { type: string | null; cursor: number; end?: number }
  length: number
  bpm: number
  quarterBpm: number
  pulseLength: number
  pulseSymbol: string
  pulses: number
  beats: number
  unit: number
  key: string
  tonality: string
  fifths: number
  endClefs: string[]
  dyn: string
}
export interface Note {
  t: number
  h: number
  midi: number
  end: number
  roll: number
  dyn: string
}
export type Score = ReturnType<typeof import('./music').parseScore>

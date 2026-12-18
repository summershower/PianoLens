import { ledger, reading } from '../core/reading'
import type { DrawnBar } from './layout'
// Reserve independent strips for each hand, outside fingerings and stems.
// Stack a chord vertically and stagger nearby labels without moving their attacks.
export function readingLabels(
  svg: SVGSVGElement,
  bars: DrawnBar[],
  mode: string,
  scope: string,
  scale: number,
  top: number,
  bottom: number,
) {
  const size = Math.max(14, Math.ceil(12 / scale))
  const ctx = document.createElement('canvas').getContext('2d')!
  ctx.font = '600 ' + size + 'px Arial, sans-serif'
  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g')
  group.setAttribute('class', 'reading-labels')
  const line = size + (mode === 'number' ? 18 : 4)
  const width = svg.viewBox.baseVal.width
  const heights = [0, 0]
  for (const hand of [0, 1]) {
    const ends: number[] = []
    const stacks = new Map<
      number,
      {
        x: number
        notes: Map<string, { text: string; dots?: number; midi: number }>
      }
    >()
    for (const bar of bars) {
      for (const e of bar.events[hand]) {
        for (const p of e.pitches) {
          if (scope === 'ledger' && !ledger(p, e.clef)) continue
          if (scope === 'altered' && !p.alter) continue
          if (!stacks.has(e.t)) stacks.set(e.t, { x: e.x, notes: new Map() })
          stacks.get(e.t)!.notes.set(p.key + p.alter, {
            ...reading(p, bar, mode),
            midi: p.midi,
          })
        }
      }
    }
    for (const { x, notes } of [...stacks.values()].sort((a, b) => a.x - b.x)) {
      const sorted = [...notes.values()].sort((a, b) =>
        hand ? b.midi - a.midi : a.midi - b.midi,
      )
      const half =
        Math.max(...sorted.map((n) => ctx.measureText(n.text).width)) / 2 + 2
      const cx = Math.max(half, Math.min(width - half, x))
      let lane = 0
      while (
        ends.slice(lane, lane + sorted.length).some((end) => end > cx - half)
      )
        lane++
      for (const { text, dots } of sorted) {
        const y =
          (hand ? bottom : top + 24) + (hand ? 1 : -1) * (lane + 0.5) * line
        const label = document.createElementNS(
          'http://www.w3.org/2000/svg',
          'text',
        )
        label.setAttribute(
          'class',
          hand ? 'reading-label left-hand' : 'reading-label',
        )
        label.setAttribute('x', String(cx))
        label.setAttribute('y', String(y + size * 0.34))
        label.style.fontSize = size + 'px'
        label.textContent = text
        group.append(label)
        for (let k = 0; k < Math.abs(dots || 0); k++) {
          const dot = document.createElementNS(
            'http://www.w3.org/2000/svg',
            'circle',
          )
          dot.setAttribute('cx', String(cx))
          dot.setAttribute(
            'cy',
            String(y - Math.sign(dots!) * (size * 0.5 + 2 + k * 3)),
          )
          dot.setAttribute('r', '1.25')
          dot.setAttribute(
            'class',
            hand ? 'reading-dot left-hand' : 'reading-dot',
          )
          group.append(dot)
        }
        ends[lane++] = cx + half
      }
    }
    heights[hand] = ends.length ? ends.length * line + 6 : 0
  }
  svg.append(group)
  return heights
}

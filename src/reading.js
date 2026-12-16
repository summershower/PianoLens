const letters = 'CDEFGAB'
const syllables = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si']
const sign = (n) => (n < 0 ? '♭' : '♯').repeat(Math.abs(n))

export function ledger(p, clef) {
  // Test staff positions, not sounding pitch. The first space outside
  // either staff needs no ledger line, and an 8va changes only the register.
  const line = Number(p.key.split('/')[1]) * 7 + letters.indexOf(p.step)
  return clef === 'treble' ? line <= 28 || line >= 40 : line <= 16 || line >= 28
}

export function reading(p, bar, mode) {
  const i = letters.indexOf(p.step)
  if (mode === 'fixed') return { text: sign(p.alter) + syllables[i] }
  if (mode === 'number') {
    // Movable Do, with the relative major as 1 (minor tonic = 6).
    const key = bar.key
    const degree = (i - letters.indexOf(key[0]) + 7) % 7
    const changed = (bar.fifths > 0 ? 'FCGDAEB' : 'BEADGCF').slice(
      0,
      Math.abs(bar.fifths),
    )
    const delta =
      p.alter - (changed.includes(p.step) ? Math.sign(bar.fifths) : 0)
    // Place the reference tonic nearest middle C, preserving written octaves.
    const tonicOctave = 'GAB'.includes(key[0]) || key === 'F#' ? 3 : 4
    const dots = p.octave - tonicOctave - Number(i < letters.indexOf(key[0]))
    return { text: sign(delta) + (degree + 1), dots }
  }
  return { text: p.step + sign(p.alter) + p.octave }
}

export function tappedPitch(p, bar, mode) {
  const { text, dots } = reading(p, bar, mode)
  return text + (dots ? (dots > 0 ? '↑' : '↓').repeat(Math.abs(dots)) : '')
}

// Reserve independent strips for each hand, outside fingerings and stems.
// Stack a chord vertically and stagger nearby labels without moving their attacks.
export function readingLabels(svg, bars, mode, scope, scale, top, bottom) {
  const size = Math.max(14, Math.ceil(12 / scale))
  const ctx = document.createElement('canvas').getContext('2d')
  ctx.font = '600 ' + size + 'px Arial, sans-serif'
  const group = document.createElementNS(svg.namespaceURI, 'g')
  group.setAttribute('class', 'reading-labels')
  const line = size + (mode === 'number' ? 18 : 4)
  const width = svg.viewBox.baseVal.width
  const heights = [0, 0]
  for (const hand of [0, 1]) {
    const ends = []
    const stacks = new Map()
    for (const bar of bars) {
      for (const e of bar.events[hand]) {
        for (const p of e.pitches) {
          if (scope === 'ledger' && !ledger(p, e.clef)) continue
          if (scope === 'altered' && !p.alter) continue
          if (!stacks.has(e.t)) stacks.set(e.t, { x: e.x, notes: new Map() })
          stacks
            .get(e.t)
            .notes.set(p.key + p.alter, {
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
        const label = document.createElementNS(svg.namespaceURI, 'text')
        label.setAttribute(
          'class',
          hand ? 'reading-label left-hand' : 'reading-label',
        )
        label.setAttribute('x', cx)
        label.setAttribute('y', y + size * 0.34)
        label.style.fontSize = size + 'px'
        label.textContent = text
        group.append(label)
        for (let k = 0; k < Math.abs(dots || 0); k++) {
          const dot = document.createElementNS(svg.namespaceURI, 'circle')
          dot.setAttribute('cx', cx)
          dot.setAttribute('cy', y - Math.sign(dots) * (size * 0.5 + 2 + k * 3))
          dot.setAttribute('r', 1.25)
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

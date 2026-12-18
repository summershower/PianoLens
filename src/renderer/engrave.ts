import type { Harmony, Pitch, Score } from '../core/model'
import type { Preferences } from '../storage/preferences'
import {
  createLayout,
  type DrawnBar,
  type DrawnEvent,
  type Layout,
} from './layout'
type Inspect = (button: HTMLButtonElement, chord: Harmony) => void
type Select = (bar: DrawnBar, note?: DrawnEvent) => void
import { readingLabels } from './labels'
import {
  Renderer,
  Stave,
  StaveNote,
  Tuplet,
  GraceNote,
  ClefNote,
  NoteSubGroup,
  GraceNoteGroup,
  StaveConnector,
  StaveTie,
  Formatter,
  Voice,
  Beam,
  Fraction,
  Stroke,
  Tremolo,
  Dot,
  Barline,
  Articulation,
  Modifier,
  Accidental,
} from 'vexflow'
const types: Record<string, string> = {
  whole: 'w',
  half: 'h',
  quarter: 'q',
  eighth: '8',
  '16th': '16',
  '32nd': '32',
  '64th': '64',
}
const alter: Record<string, string> = {
  'flat-flat': 'bb',
  flat: 'b',
  sharp: '#',
  natural: 'n',
}
function link(
  a: DrawnEvent | null,
  b: DrawnEvent | null,
  ctx: ReturnType<Renderer['getContext']>,
) {
  const indices = (event: DrawnEvent | null, flag: 'tie' | 'tied') =>
    event?.pitches.flatMap((p, i) => (p[flag] ? [i] : []))
  const first = indices(a, 'tie')
  const last = indices(b, 'tied')
  const tie = new StaveTie({
    first_note: a?.vf,
    last_note: b?.vf,
    first_indices: first || last,
    last_indices: last || first,
  })
  const note = [a, b].find(
    (e) => e && e.bar.voices.filter((v) => v.h === e.h).length > 1,
  )
  if (note) tie.setDirection(-note.vf.getStemDirection())
  tie.setContext(ctx).draw()
}
function mark(
  svg: SVGSVGElement,
  tag: string,
  attrs: Record<string, number | string>,
  text: string | number = '',
) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, String(v)))
  el.textContent = String(text)
  svg.append(el)
  return el
}
function prepare(bar: DrawnBar, cached?: number) {
  const beams: Beam[] = []
  const tuplets: Tuplet[] = []
  const voices = bar.voices.map((voice) => {
    const { h } = voice
    const list = voice.list.filter((e) => !e.grace)
    const staff = bar.voices.filter((v) => v.h === h)
    const stem = staff.length === 1 ? 0 : staff[0] === voice ? 1 : -1

    const tickables = list.map((e) => {
      const clef = e.clef
      const rest = !e.pitches.length
      const keys = e.measureRest
        ? [clef === 'bass' ? 'f/3' : 'd/5']
        : rest
          ? [
              clef === 'bass'
                ? stem > 0
                  ? 'a/3'
                  : stem < 0
                    ? 'f/2'
                    : 'd/3'
                : stem > 0
                  ? 'f/5'
                  : stem < 0
                    ? 'd/4'
                    : 'b/4',
            ]
          : e.pitches.map((p) => p.key)
      const note = (e.vf = new StaveNote({
        keys,
        clef,
        // A centered whole rest fills a bar even in meters such as 3/4.
        align_center: e.measureRest,
        duration_override: e.measureRest
          ? new Fraction(bar.beats, bar.unit)
          : undefined,
        auto_stem: !stem,
        stem_direction: stem || 1,
        duration: types[e.type] + (e.dot ? 'd' : '') + (rest ? 'r' : ''),
      }))
      e.pitches.forEach((p, j) => {
        if (alter[p.acc ?? ''])
          note.addModifier(new Accidental(alter[p.acc ?? '']), j)
      })
      if (e.newClef)
        note.addModifier(
          new NoteSubGroup([new ClefNote(e.newClef, 'small')]),
          0,
        )
      if (e.ornaments.length) {
        const smallNotes = e.ornaments.map((small) => {
          small.vf = new GraceNote({
            clef,
            keys: small.pitches.map((p) => p.key),
            duration: types[small.type],
            slash: false,
          })
          small.pitches.forEach((p, j) => {
            if (alter[p.acc ?? ''])
              small.vf.addModifier(new Accidental(alter[p.acc ?? '']), j)
          })
          return small.vf
        })
        const group = new GraceNoteGroup(smallNotes)
        if (smallNotes.length > 1) group.beamNotes()
        note.addModifier(group, 0)
      }
      if (e.dot) Dot.buildAndAttach([note], { all: true })
      if (e.arp)
        note.addModifier(
          new Stroke(Stroke.Type.ARPEGGIO_DIRECTIONLESS, {
            all_voices: false,
          }),
          0,
        )
      if (e.tremolo) note.addModifier(new Tremolo(e.tremolo), 0)
      if (e.fermata)
        note.addModifier(
          new Articulation('a@a').setPosition(Modifier.Position.ABOVE),
          0,
        )
      if (e.tenuto)
        note.addModifier(
          new Articulation('a-').setPosition(Modifier.Position.ABOVE),
          0,
        )
      return note
    })
    list.forEach((e, j) => {
      if (e.tupletStart)
        tuplets.push(
          new Tuplet(tickables.slice(j, j + e.tuplet), {
            num_notes: e.tuplet,
            notes_occupied: e.tuplet - 1,
          }),
        )
    })
    beams.push(
      ...Beam.generateBeams(tickables, {
        maintain_stem_directions: !!stem,
        groups: [
          new Fraction(
            bar.unit === 8 && bar.beats % 3 === 0
              ? 3
              : bar.unit === 4 &&
                  bar.beats === 4 &&
                  // Mixed quarters and eighths need beat-sized groups so a
                  // quarter doesn't prevent its neighboring pair from beaming.
                  list.every((e) => e.writtenLength === 0.5)
                ? 2
                : 1,
            bar.unit,
          ),
        ],
      }),
    )
    return new Voice({
      num_beats: (bar.length * bar.unit) / 4,
      beat_value: bar.unit,
    }).addTickables(tickables)
  })
  const fmt = new Formatter()
  for (const h of [0, 1])
    fmt.joinVoices(voices.filter((_, j) => bar.voices[j].h === h))
  const minimum =
    cached ??
    Math.max(
      125,
      bar.harmonies.length * 75,
      fmt.preCalculateMinTotalWidth(voices) + 30,
    )
  return { voices, beams, tuplets, fmt, minimum }
}

// One vertical stack per attack, including simultaneous notes in different voices.
function fingerLabels(
  svg: SVGSVGElement,
  bar: DrawnBar,
  top: number,
  gap: number,
  bounds: { top: number; bottom: number },
) {
  bar.events.forEach((staff, hand) => {
    const stacks = new Map<number, { x: number; pitches: Pitch[] }>()
    let baseline = hand ? top + gap + 96 : top + 30
    for (const e of staff) {
      if (!e.pitches.length) continue
      const ys = [...e.vf.getYs()]
      if (e.vf.hasStem()) ys.push(e.vf.getStemExtents().topY)
      baseline = hand
        ? Math.max(baseline, Math.max(...ys) + 20)
        : Math.min(baseline, Math.min(...ys) - (e.fermata ? 36 : 10))
      for (const p of e.pitches) {
        if (!p.finger) continue
        if (!stacks.has(e.t)) stacks.set(e.t, { x: e.x, pitches: [] })
        stacks.get(e.t)!.pitches.push(p)
      }
    }
    for (const { x, pitches } of stacks.values()) {
      pitches.sort((a, b) => b.midi - a.midi)
      pitches.forEach((p, i) => {
        const y = baseline + (hand ? i : i + 1 - pitches.length) * 14
        // Move a long repeated-note pattern right of the left barline.
        const cx = Math.max(x, bar.x + 5 + p.finger!.length * 4)
        mark(
          svg,
          'text',
          { x: cx, y, class: hand ? 'finger left-hand' : 'finger' },
          p.finger,
        )
        bounds.top = Math.min(bounds.top, y - 40)
        bounds.bottom = Math.max(bounds.bottom, y + 12)
      })
    }
  })
}

// Redraw just the annotations, preserving the engraved score and playhead.
export function showAnnotations(
  container: HTMLElement,
  score: Layout,
  prefs: Preferences,
) {
  const fingers = score.hasFingering && prefs.fingering
  const labels = prefs.reading !== 'off' && prefs.scope !== 'tap'
  container.classList.toggle('show-fingers', fingers)
  const width = container.clientWidth
  const groups = new Map<HTMLElement, DrawnBar[]>()
  for (const bar of score.bars) {
    if (!groups.has(bar.row)) groups.set(bar.row, [])
    groups.get(bar.row)!.push(bar)
  }
  for (const [row, bars] of groups) {
    const svg = row.querySelector('svg')!
    const box = svg.viewBox.baseVal
    const top = fingers ? Number(svg.dataset.top) : 0
    const bottom = fingers
      ? Number(svg.dataset.bottom)
      : Number(svg.dataset.height)
    svg.querySelector('.reading-labels')?.remove()
    const [above, below] = labels
      ? readingLabels(
          svg,
          bars,
          prefs.reading,
          prefs.scope,
          width / box.width,
          top,
          bottom,
        )
      : [0, 0]
    box.y = top - above
    box.height = bottom + below - box.y
    for (const header of svg.querySelectorAll('.measure-number, .tempo'))
      header.setAttribute('transform', 'translate(0 ' + box.y + ')')
    for (const hit of row.querySelectorAll<HTMLElement>('.measure')) {
      hit.style.setProperty('--above', (above / (box.height - 32)) * 100 + '%')
      hit.style.setProperty('--below', (below / (box.height - 32)) * 100 + '%')
      hit.style.top = (24 / box.height) * 100 + '%'
      hit.style.height = ((box.height - 32) / box.height) * 100 + '%'
    }
  }
}

// Interpolate between engraved onsets for the playhead and off-beat symbols.
export function positionAt(bar: DrawnBar, t: number) {
  const i = bar.coords.findIndex(([v]) => v > t)
  if (i < 0) return bar.coords.at(-1)![1]
  if (!i) return bar.coords[0][1]
  const [ta, xa] = bar.coords[i - 1],
    [tb, xb] = bar.coords[i]
  return xa + ((xb - xa) * (t - ta)) / (tb - ta)
}

function chordTrack(
  row: HTMLElement,
  group: DrawnBar[],
  width: number,
  viewWidth: number,
  inspect: Inspect,
) {
  const track = document.createElement('div')
  track.className = 'chord-track'
  for (const bar of group) {
    for (const chord of bar.harmonies) {
      const button = document.createElement('button')
      button.className = 'chord'
      button.textContent = chord.symbol
      button.ariaLabel = '第 ' + (bar.idx + 1) + ' 小节和弦 ' + chord.symbol
      button.onclick = () => inspect(button, chord)
      button.style.left = (positionAt(bar, chord.t) / width) * 100 + '%'
      chord.button = button
      track.append(button)
    }
  }
  if (track.childElementCount) {
    track.style.fontSize =
      Math.max(14, Math.min(20, (17 * viewWidth) / width)) + 'px'
    row.classList.add('has-chords')
    row.append(track)
  }
}

// At small zoom levels, keep dense changes over their beat instead of
// pushing a chain of wide chord names into the next measure or off screen.
function spaceChords(container: HTMLElement) {
  const placements: [HTMLElement, number, number][] = [],
    heights: [HTMLElement, number][] = []
  for (const track of container.querySelectorAll('.chord-track')) {
    const width = track.clientWidth
    const ends: number[] = []
    for (const button of track.querySelectorAll('button')) {
      const x = (parseFloat(button.style.left) * width) / 100
      const w = button.offsetWidth
      const left = Math.max(0, Math.min(x - w / 2, width - w))
      let lane = 0
      while (ends[lane] > Math.min(left + 6, width - w)) lane++
      const start = Math.max(ends[lane] || 0, left)
      ends[lane] = start + w + 2
      placements.push([button, start + w / 2 - x, lane])
    }
    heights.push([track.parentElement!, ends.length])
  }
  for (const [row, count] of heights)
    row.style.setProperty('--chord-height', 38 * count + 'px')
  for (const [button, shift, lane] of placements) {
    button.style.marginLeft = shift + 'px'
    button.style.bottom = 38 * lane + 'px'
  }
}

// Keep both hands in view when the rhythm panel reduces the available
// height. Respect explicit magnification and never shrink a system below 80%.
export function fitSystems(
  container: HTMLElement,
  height: number,
  prefs: Preferences,
) {
  const fit = prefs.rhythm && prefs.zoom <= 100
  const width = container.clientWidth
  // Narrower systems can wrap another line of chord symbols.
  for (let pass = 0; pass < 2; pass++) {
    let changed = false
    for (const row of container.querySelectorAll<HTMLElement>(
      ':scope > .system',
    )) {
      const box = row.querySelector('svg')!.viewBox.baseVal
      const header =
        prefs.chords && row.classList.contains('has-chords')
          ? parseFloat(row.style.getPropertyValue('--chord-height')) || 38
          : 0
      const limit = ((height - header - 12) * box.width) / box.height
      const target = fit ? Math.max(width * 0.8, limit) : width
      if (pass && target >= (parseFloat(row.style.maxWidth) || width)) continue
      row.style.maxWidth = target < width ? target + 'px' : ''
      changed = true
    }
    if (!changed) break
    spaceChords(container)
    if (!fit || !prefs.chords) break
  }
}

// Minimum widths depend on notation, not on zoom or viewport size.
const minimumWidths = new WeakMap<Score, number[]>()
export async function engrave(
  container: HTMLElement,
  source: Score,
  zoom: number,
  select: Select,
  prefs: Preferences,
  inspect: Inspect,
  signal: AbortSignal,
  focus: number,
) {
  const score = createLayout(source)
  let slice = performance.now()
  const yieldFrame = async () => {
    await new Promise<void>((resolve) => setTimeout(resolve, 0))
    signal.throwIfAborted()
    slice = performance.now()
  }
  const viewWidth = container.clientWidth
  const available = Math.max(
    390,
    viewWidth /
      ((zoom / 100) *
        (innerWidth > innerHeight
          ? Math.max(0.82, Math.min(0.96, (innerHeight - 422) / 470))
          : 0.97)),
  )
  const count = Math.max(1, Math.min(4, Math.floor((available - 80) / 212)))
  const rows = document.createDocumentFragment(),
    ties = new Map<string, DrawnEvent>()

  // Reserve space for signatures and modifiers before sharing spare room.
  const prepared: ReturnType<typeof prepare>[] = []
  const minimum = minimumWidths.get(source) ?? []
  if (!minimum.length) {
    for (const b of score.bars) {
      const part = prepare(b)
      prepared.push(part)
      minimum.push(part.minimum)
      if (performance.now() - slice > 12) await yieldFrame()
    }
    minimumWidths.set(source, minimum)
  }
  const systems: {
    group: DrawnBar[]
    widths: number[]
    used: number
    index: number
  }[] = []
  for (let r = 0; r < score.bars.length;) {
    const group: DrawnBar[] = [],
      widths: number[] = []
    let used = 30
    while (group.length < count && r < score.bars.length) {
      const b = score.bars[r],
        prev = score.bars[r - 1]
      const clefChange = prev && b.clefs.some((c, h) => prev.endClefs[h] !== c)
      const header =
        group.length === 0
          ? 58 + Math.abs(b.fifths) * 11 + (!prev ? 30 : 0)
          : clefChange
            ? 38
            : 0
      const needed = minimum[r] + header
      if (group.length && used + needed > available) break
      // Keep a final tied sustain with its attack if both fit on a new row.
      if (group.length && r === score.bars.length - 2) {
        const last = minimum[r + 1]
        if (
          (group.length + 2 > count || used + needed + last > available) &&
          30 + 58 + Math.abs(b.fifths) * 11 + minimum[r] + last <= available &&
          score.bars[r + 1].events.some((staff) => staff[0]?.tied)
        )
          break
      }
      widths.push(needed)
      used += needed
      group.push(b)
      r++
    }
    systems.push({ group, widths, used, index: systems.length })
  }
  // Draw the active system first. Cross-system ties use open ends on both sides.
  const focusRow = systems.findIndex((s) =>
    s.group.some((b) => b.idx === focus),
  )
  const ordered: HTMLElement[] = []
  systems.sort(
    (a, b) => Math.abs(a.index - focusRow) - Math.abs(b.index - focusRow),
  )
  for (const { group, widths, used, index } of systems) {
    ties.clear()
    const width = Math.max(available, used)
    // Both staves can place tuplet numbers in the space between them.
    const hasTuplets = (staff: DrawnEvent[]) => staff.some((e) => e.tuplet)
    const upperTuplets = group.some((b) => hasTuplets(b.events[0]))
    const lowerTuplets = group.some((b) => hasTuplets(b.events[1]))
    const extraSpace = group.some(
      (b) =>
        b.wedge ||
        b.events[0].some((e) => e.pitches.some((p) => p.midi < 53)) ||
        b.events[1].some(
          (e) =>
            (b.dynamic && e.fermata) ||
            (e.clef === 'bass' &&
              e.pitches.some((p) => p.midi >= (b.dynamic ? 60 : 67))),
        ),
    )
    const gap = group.some((b) => b.events.every(hasTuplets))
      ? 166
      : upperTuplets || lowerTuplets || extraSpace
        ? 143
        : 99
    const high = group.some((b) =>
      b.events[0].some((e) =>
        e.pitches.some((p) => p.midi - 12 * b.oct[0] >= 86 || b.oct[0]),
      ),
    )
    // Leave room for a fermata below the octave line.
    const top = group.some(
      (b) => b.oct[0] && b.events[0].some((e) => e.fermata),
    )
      ? 64
      : upperTuplets
        ? 55
        : high
          ? 48
          : 25
    // Low ledger lines can extend below the system, especially with
    // downward beams or the down-stems of a second voice.
    const lowBass = group.some((b) =>
      b.events[1].some((e) => e.pitches.some((p) => p.midi < 36)),
    )
    const height =
      (lowerTuplets ? 32 : 0) +
      (lowBass ? 30 : 0) +
      top -
      25 +
      gap -
      99 +
      (group.some((b) =>
        b.events[1].some((e) =>
          e.pitches.some(
            (p) =>
              (p.midi <= 64 && e.clef === 'treble') ||
              (p.midi < 47 && e.clef === 'bass') ||
              b.oct[1],
          ),
        ),
      )
        ? 260
        : 235)
    const bounds = { top: 0, bottom: height }
    const row = document.createElement('div')
    row.className = 'system'
    const renderer = new Renderer(row, Renderer.Backends.SVG)
    renderer.resize(width, height)
    const ctx = renderer.getContext(),
      svg = row.querySelector('svg')!
    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height)
    svg.setAttribute('preserveAspectRatio', 'xMinYMin meet')
    svg.removeAttribute('style')
    svg.removeAttribute('width')
    svg.removeAttribute('height')
    const label = (x: number, y: number, text: string | number, cls: string) =>
      mark(svg, 'text', { x, y, class: cls }, text)
    const weights = group.map(
      (b) => Math.max(...b.events.map((list) => list.length)) * 0.047 + 0.78,
    )
    const total = weights.reduce((a, b) => a + b)
    let x = 24
    group.forEach((bar, i) => {
      const first = i === 0,
        prev = score.bars[bar.idx - 1]
      const w = widths[i] + ((width - used) * weights[i]) / total
      const staves = bar.clefs.map((clef, h) => {
        const stave = new Stave(x, top + h * gap, w)
        if (first || prev.endClefs[h] !== clef) stave.addClef(clef)
        if (first || prev.key !== bar.key)
          stave.addKeySignature(bar.key, first ? undefined : prev.key)
        if (!prev || prev.beats !== bar.beats || prev.unit !== bar.unit)
          stave.addTimeSignature(bar.beats + '/' + bar.unit)
        if (bar.line)
          stave.setEndBarType(
            bar.line === 'light-heavy' ? Barline.type.END : Barline.type.DOUBLE,
          )
        return stave
      })
      const sx = Math.max(...staves.map((s) => s.getNoteStartX())) + 4
      staves.forEach((s) => s.setNoteStartX(sx).setContext(ctx).draw())
      if (first)
        for (const type of ['brace', 'singleLeft'] as const)
          new StaveConnector(staves[0], staves[1])
            .setType(type)
            .setContext(ctx)
            .draw()
      new StaveConnector(staves[0], staves[1])
        .setType('singleRight')
        .setContext(ctx)
        .draw()
      const { voices, beams, tuplets, fmt } =
        prepared[bar.idx] ?? prepare(bar, minimum[bar.idx])
      voices.forEach((v, j) => v.setStave(staves[bar.voices[j].h]))
      fmt.format(voices, x + w - sx - 13)
      // Let the held melody and the moving voice share a filled notehead
      // even when only the longer stem has an augmentation dot.
      for (const staff of bar.events) {
        const heads = new Map<string, DrawnEvent>()
        for (const e of staff) {
          if (e.pitches.length !== 1 || e.grace || e.writtenLength >= 2)
            continue
          const key = e.t + '/' + e.pitches[0].key
          const other = heads.get(key)
          if (other && other.voice !== e.voice) {
            e.vf.setXShift(0)
            other.vf.setXShift(0)
          }
          heads.set(key, e)
        }
      }
      voices.forEach((v) => v.draw(ctx, v.getStave()))
      beams.forEach((b) => b.setContext(ctx).draw())
      // Beam drawing finalizes the stem heights used to place tuplet numbers.
      tuplets.forEach((t) => t.setContext(ctx).draw())
      const points = new Map<number, number>()
      bar.events.forEach((list) =>
        list.forEach((e) => {
          e.x = e.vf.getAbsoluteX() + 6
          if (!e.measureRest && !e.hiddenRest && (!e.grace || !points.has(e.t)))
            points.set(e.t, e.x)
          e.el = svg.querySelector('#vf-' + e.vf.getAttribute('id'))
          if (e.hiddenRest) e.el?.setAttribute('visibility', 'hidden')
          const prevTie = ties.get(e.voice)
          if (e.tied) {
            if (prevTie?.bar.row === row || prevTie?.bar === bar)
              link(prevTie, e, ctx)
            else link(null, e, ctx)
          }
          if (e.tie) ties.set(e.voice, e)
          else ties.delete(e.voice)
        }),
      )
      if (!points.size) points.set(bar.start, sx)
      const coords = [
        ...points.entries(),
        [bar.start + bar.length, x + w] as [number, number],
      ].sort(([t], [u]) => t - u)
      Object.assign(bar, { x, w, row, coords, width })
      if (score.hasFingering) fingerLabels(svg, bar, top, gap, bounds)
      const ax = coords[0][1]
      label(x + 3, 20, bar.idx + 1, 'measure-number')
      if (bar.words || bar.tempo)
        label(
          x + (bar.idx >= 99 ? 38 : 28),
          20,
          [bar.words, bar.tempo && bar.pulseSymbol + ' = ' + bar.tempo]
            .filter(Boolean)
            .join('  '),
          'tempo',
        )
      for (const { words, cursor, below } of bar.directions)
        label(
          (points.get(bar.start + cursor) || ax) - 6,
          below ? top + 116 : 20,
          words,
          below ? 'dyn' : 'tempo',
        )
      if (bar.dynamic) {
        // Keep dynamics below the stems and beams of the upper staff.
        const dx = points.get(bar.start + bar.dynamic.cursor) || ax
        let baseline = top + (bar.wedge ? 138 : 121)
        for (const e of bar.events[0]) {
          if (e.x < dx - 6 || e.x > dx + 30 || !e.pitches.length) continue
          baseline = Math.max(baseline, ...e.vf.getYs().map((y) => y + 24))
          if (e.vf.hasStem() && e.vf.getStemDirection() < 0)
            baseline = Math.max(baseline, e.vf.getStemExtents().topY + 20)
        }
        label(dx - 6, baseline, bar.dynamic.dyn, 'dyn')
      }
      if (bar.wedge && bar.wedge.type !== 'stop') {
        const start = points.get(bar.start + bar.wedge.cursor) || ax
        const end =
          points.get(bar.start + (bar.wedge.end ?? bar.length)) || x + w
        mark(svg, 'path', {
          d:
            'M ' +
            start +
            ' ' +
            (top + 122) +
            ' L ' +
            (end - 10) +
            ' ' +
            (top + 127) +
            ' L ' +
            start +
            ' ' +
            (top + 132),
          stroke: '#212132',
          fill: 'none',
        })
      }
      bar.oct.forEach((v, h) => {
        if (!v) return
        const ox = ax + (h && bar.dynamic ? 38 : 0),
          y = h ? top + gap + 12 : 36,
          show = first || prev.oct[h] !== v || prev.octaveStop[h] != null
        const stop = bar.octaveStop[h]
        const next =
          stop == null ? undefined : bar.events[h].find((e) => e.t >= stop)
        const end = next || score.bars[bar.idx + 1]?.oct[h] !== v
        if (show) label(ox - 5, y + 5, Math.abs(v) === 2 ? '15' : '8', 'octave')
        mark(svg, 'path', {
          d:
            'M ' +
            (show ? ox + 14 : x) +
            ' ' +
            y +
            ' H ' +
            (next ? next.x - 12 : x + w - 1) +
            (end ? ' v 8' : ''),
          'stroke-width': 1,
          'stroke-dasharray': '4 3',
          stroke: '#3a3947',
          fill: 'none',
        })
      })
      const hit = document.createElement('button')
      hit.type = 'button'
      hit.className = 'measure'
      hit.setAttribute('aria-label', '第 ' + (bar.idx + 1) + ' 小节')
      Object.assign(hit.style, {
        left: (x / width) * 100 + '%',
        width: (w / width) * 100 + '%',
        top: (24 / height) * 100 + '%',
        height: ((height - 32) / height) * 100 + '%',
      })
      hit.onclick = (ev) => {
        const bounds = svg.getBoundingClientRect()
        const px = ((ev.clientX - bounds.left) * width) / bounds.width,
          box = svg.viewBox.baseVal,
          py = box.y + ((ev.clientY - bounds.top) * box.height) / bounds.height
        // Voices can start at the same x, and ledger lines can cross the midpoint.
        let near,
          distance = Infinity
        for (const e of bar.events.flat()) {
          const dx = Math.abs(px - e.x)
          if (dx >= 14 || !e.pitches.length) continue
          const dy = Math.min(...e.vf.getYs().map((y) => Math.abs(y - py)))
          const d = Math.hypot(dx, dy)
          if (dy < 24 && d < distance) {
            near = e
            distance = d
          }
        }
        select(bar, near)
      }
      bar.hit = hit
      row.append(hit)
      x += w
    })
    ties.forEach((e) => {
      if (e) link(e, null, ctx)
    })
    Object.assign(svg.dataset, { ...bounds, height })
    if (score.hasChords) chordTrack(row, group, width, viewWidth, inspect)
    ordered[index] = row
    if (performance.now() - slice > 12) await yieldFrame()
  }
  signal.throwIfAborted()
  rows.append(...ordered)
  return {
    score,
    commit() {
      container.replaceChildren(rows)
      showAnnotations(container, score, prefs)
    },
  }
}

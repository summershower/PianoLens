import {
  Renderer,
  Stave,
  StaveNote,
  StaveConnector,
  StaveTie,
  Formatter,
  Voice,
  Beam,
  Fraction,
  Stroke,
  Dot,
  Barline,
  Articulation,
  Modifier,
  Accidental,
} from 'vexflow'
const types = {
  whole: 'w',
  half: 'h',
  quarter: 'q',
  eighth: '8',
  '16th': '16',
  '32nd': '32',
}
const alter = { flat: 'b', sharp: '#', natural: 'n' }
function link(a, b, ctx) {
  const indices = (a || b).pitches.map((_, i) => i)
  new StaveTie({
    first_note: a?.vf,
    last_note: b?.vf,
    first_indices: indices,
    last_indices: indices,
  })
    .setContext(ctx)
    .draw()
}
function mark(svg, tag, attrs, text = '') {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag)
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v))
  el.textContent = text
  svg.append(el)
  return el
}
export function engrave(container, score, zoom, select) {
  const viewWidth = container.clientWidth
  const width = Math.max(
    390,
    viewWidth /
      ((zoom / 100) *
        (innerWidth > innerHeight
          ? Math.max(0.82, Math.min(0.96, (innerHeight - 422) / 470))
          : 0.97)),
  )
  const count = Math.max(1, Math.min(4, Math.floor((width - 80) / 212)))
  const rows = document.createDocumentFragment(),
    ties = [null, null]

  for (let r = 0; r < score.bars.length; r += count) {
    const group = score.bars.slice(r, r + count)
    const height = group.some((b) =>
      b.events[1].some((e) =>
        e.pitches.some(
          (p) =>
            (p.midi < 60 && b.clefs[1] === 'treble') ||
            (p.midi < 47 && b.clefs[1] === 'bass') ||
            b.oct[1],
        ),
      ),
    )
      ? 260
      : 235
    const row = document.createElement('div')
    row.className = 'system'
    const renderer = new Renderer(row, Renderer.Backends.SVG)
    renderer.resize(width, height)
    const ctx = renderer.getContext(),
      svg = row.querySelector('svg')
    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height)
    svg.setAttribute('preserveAspectRatio', 'xMinYMin meet')
    svg.removeAttribute('style')
    svg.removeAttribute('width')
    svg.removeAttribute('height')
    const label = (x, y, text, cls) =>
      mark(svg, 'text', { x, y, class: cls }, text)
    const weights = group.map(
      (b) => Math.max(...b.events.map((list) => list.length)) * 0.047 + 0.78,
    )
    const total = weights.reduce((a, b) => a + b)
    let x = 24
    group.forEach((bar, i) => {
      const first = i === 0,
        prev = score.bars[bar.idx - 1]
      const w = ((width - 98) * weights[i]) / total + (first ? 68 : 0)
      const staves = bar.clefs.map((clef, h) => {
        const stave = new Stave(x, 25 + h * 99, w)
        if (first || prev.clefs[h] !== clef) stave.addClef(clef)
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
        for (const type of ['brace', 'singleLeft'])
          new StaveConnector(...staves).setType(type).setContext(ctx).draw()
      new StaveConnector(...staves)
        .setType('singleRight')
        .setContext(ctx)
        .draw()
      const beams = []
      const voices = bar.events.map((list, h) => {
        const clef = bar.clefs[h]
        const tickables = list.map((e) => {
          const rest = !e.pitches.length
          const keys = rest
            ? [clef === 'bass' ? 'd/3' : 'b/4']
            : e.pitches.map((p) => p.key)
          const note = (e.vf = new StaveNote({
            keys,
            clef,
            auto_stem: true,
            duration: types[e.type] + (e.dot ? 'd' : '') + (rest ? 'r' : ''),
          }))
          e.pitches.forEach((p, j) => {
            if (alter[p.acc]) note.addModifier(new Accidental(alter[p.acc]), j)
          })
          if (e.dot) Dot.buildAndAttach([note], { all: true })
          if (e.arp)
            note.addModifier(
              new Stroke(Stroke.Type.ARPEGGIO_DIRECTIONLESS, {
                all_voices: false,
              }),
              0,
            )
          if (e.fermata)
            note.addModifier(
              new Articulation('a@a').setPosition(Modifier.Position.ABOVE),
              0,
            )
          return note
        })
        beams.push(
          ...Beam.generateBeams(tickables, {
            groups: [
              new Fraction(
                bar.unit === 8 && bar.beats % 3 === 0
                  ? 3
                  : bar.unit === 4 && bar.beats === 4
                    ? 2
                    : 1,
                bar.unit,
              ),
            ],
          }),
        )
        return new Voice({ num_beats: bar.beats, beat_value: bar.unit })
          .addTickables(tickables)
          .setStave(staves[h])
      })
      const fmt = new Formatter()
      voices.forEach((v) => fmt.joinVoices([v]))
      fmt.format(voices, x + w - sx - 13)
      voices.forEach((v, h) => v.draw(ctx, staves[h]))
      beams.forEach((b) => b.setContext(ctx).draw())
      const points = new Map()
      bar.events.forEach((list, h) =>
        list.forEach((e) => {
          e.x = e.vf.getAbsoluteX() + 6
          points.set(e.t, e.x)
          e.el = svg.querySelector('#vf-' + e.vf.getAttribute('id'))
          if (e.tied) {
            if (ties[h]?.bar.row === row || ties[h]?.bar === bar)
              link(ties[h], e, ctx)
            else link(null, e, ctx)
          }
          ties[h] = e.tie ? e : null
        }),
      )
      const coords = [
        ...points.entries(),
        [bar.start + bar.length, x + w],
      ].sort(([t], [u]) => t - u)
      Object.assign(bar, { x, w, row, coords, width })
      const ax = coords[0][1]
      label(x + 3, 20, bar.idx + 1, 'measure-number')
      if (bar.words || bar.tempo)
        label(
          x + 27,
          20,
          (bar.words || '') + (bar.tempo ? '  ♩ = ' + bar.tempo : ''),
          'tempo',
        )
      if (bar.dynamic)
        label(
          (points.get(bar.start + bar.dynamic.cursor) || ax) - 6,
          141,
          bar.dynamic.dyn,
          'dyn',
        )
      if (bar.wedge && bar.wedge.type !== 'stop') {
        const start = points.get(bar.start + bar.wedge.cursor) || ax
        mark(svg, 'path', {
          d:
            'M ' + start + ' 125 L ' + (x + w - 3) + ' 130 L ' + start + ' 135',
          stroke: '#212132',
          fill: 'none',
        })
      }
      bar.oct.forEach((v, h) => {
        if (!v) return
        const ox = ax + (h && bar.dynamic ? 38 : 0),
          y = h ? 136 : 36,
          show = first || prev.oct[h] !== v
        const end = score.bars[bar.idx + 1]?.oct[h] !== v
        if (show) label(ox - 5, y + 5, Math.abs(v) === 2 ? '15' : '8', 'octave')
        mark(svg, 'path', {
          d:
            'M ' +
            (show ? ox + 14 : x) +
            ' ' +
            y +
            ' H ' +
            (x + w - 1) +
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
        top: (48 / height) * 100 + '%',
        height: ((height - 62) / height) * 100 + '%',
      })
      hit.onclick = (ev) => {
        const bounds = row.getBoundingClientRect()
        const px = ((ev.clientX - bounds.left) * width) / bounds.width,
          py = ((ev.clientY - bounds.top) * height) / bounds.height
        const near = bar.events[py < 137 ? 0 : 1]
          .slice()
          .sort((a, b) => Math.abs(px - a.x) - Math.abs(px - b.x))
          .find(
            (e) =>
              Math.abs(px - e.x) < 14 &&
              e.pitches.length &&
              Math.min(...e.vf.getYs().map((y) => Math.abs(y - py))) < 24,
          )
        select(bar, near)
      }
      bar.hit = hit
      row.append(hit)
      x += w
    })
    ties.forEach((e) => {
      if (e) link(e, null, ctx)
    })
    rows.append(row)
  }
  container.replaceChildren(rows)
}

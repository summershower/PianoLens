// PianoLens score profile: two piano staves, one voice per staff.
// Positions and durations use quarter notes. Octave lines affect engraving only.
const value = (node, key) => node.querySelector(key)?.textContent
const steps = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
export function readScore(source, id) {
  const doc = new DOMParser().parseFromString(source, 'application/xml')
  const title = value(doc, 'work-title') || id
  let division = 1,
    bpm = 120,
    dyn = 'mp',
    start = 0,
    beats = 4,
    unit = 4,
    seconds = 0
  const clefs = ['treble', 'bass'],
    oct = [0, 0],
    bars = [],
    events = [],
    notes = [],
    attacks = []
  const open = [new Map(), new Map()]
  for (const m of doc.querySelectorAll('part > measure')) {
    let cursor = 0
    const bar = {
      idx: bars.length,
      start,
      seconds,
      events: [[], []],
      line: value(m, 'bar-style'),
    }
    for (const el of m.children) {
      const h = Number(value(el, 'staff') || 1) - 1
      if (el.tagName === 'attributes') {
        division = Number(value(el, 'divisions') || division)
        beats = Number(value(el, 'beats') || beats)
        unit = Number(value(el, 'beat-type') || unit)
        for (const c of el.querySelectorAll('clef'))
          clefs[+(c.getAttribute('number') || 1) - 1] =
            value(c, 'sign') === 'F' ? 'bass' : 'treble'
      }
      if (el.tagName === 'direction') {
        bar.words = value(el, 'words') || bar.words
        const tempo =
          el.querySelector('sound[tempo]')?.getAttribute('tempo') ||
          value(el, 'per-minute')
        if (tempo) bar.tempo = bpm = Number(tempo)
        const shift = el.querySelector('octave-shift')
        if (shift)
          oct[h] =
            shift.getAttribute('type') === 'stop'
              ? 0
              : (shift.getAttribute('type') === 'down' ? 1 : -1) *
                (shift.getAttribute('size') === '15' ? 2 : 1)
        const d = el.querySelector('dynamics')?.firstElementChild
        if (d) {
          dyn = d.tagName
          bar.dynamic = { dyn, cursor }
        }
        const wedge = el.querySelector('wedge')
        if (wedge) bar.wedge = { type: wedge.getAttribute('type'), cursor }
      }
      const len = Number(value(el, 'duration')) / division
      if (el.tagName === 'backup') cursor -= len
      if (el.tagName !== 'note') continue
      const list = bar.events[h]
      if (!el.querySelector('chord')) {
        const e = {
          h,
          t: start + cursor,
          len,
          bar,
          pitches: [],
          type: value(el, 'type'),
          dot: !!el.querySelector('dot'),
          fermata: !!el.querySelector('fermata'),
          arp: !!el.querySelector('arpeggiate'),
          tie: !!el.querySelector('tie[type="start"]'),
          tied: !!el.querySelector('tie[type="stop"]'),
          dyn,
        }
        list.push(e)
        events.push(e)
        cursor += len
      }
      const e = list.at(-1),
        step = value(el, 'step')
      if (!step) continue
      const octave = +value(el, 'octave'),
        alter = Number(value(el, 'alter') || 0)
      const midi = 12 * (octave + 1) + steps[step] + alter
      e.pitches.push({
        midi,
        key: step.toLowerCase() + '/' + (octave - oct[h]),
        acc: value(el, 'accidental'),
      })
      let n = open[h].get(midi)
      if (e.tied && n) {
        n.end = e.t + len
      } else {
        n = {
          t: e.t,
          h,
          midi,
          end: e.t + len,
          roll: e.arp ? e.pitches.length - 1 : 0,
          dyn,
        }
        notes.push(n)
        attacks.push(e.t)
      }
      if (e.tie) open[h].set(midi, n)
      else open[h].delete(midi)
    }
    const length = (beats * 4) / unit
    if (
      bar.events.some(
        (list) =>
          Math.abs(list.reduce((v, e) => v + e.len, 0) - length) > 0.00001,
      )
    )
      throw Error('请核对第 ' + (bar.idx + 1) + ' 小节的时值')
    Object.assign(bar, {
      length,
      bpm,
      beats,
      unit,
      clefs: [...clefs],
      oct: [...oct],
      dyn,
    })
    bars.push(bar)
    start += length
    seconds += (length * 60) / bpm
  }
  if (!bars.length) throw Error('乐谱格式有误')
  const locate = (t) => bars.find((b) => t < b.start + b.length) || bars.at(-1)
  const time = (t) => {
    const b = locate(t)
    return b.seconds + ((t - b.start) * 60) / b.bpm
  }
  const beat = (s) => {
    const b =
      bars.find((b) => s < b.seconds + (b.length * 60) / b.bpm) || bars.at(-1)
    return b.start + ((s - b.seconds) * b.bpm) / 60
  }
  const times = [...new Set(attacks)].sort((a, b) => a - b)
  return {
    id,
    title,
    bars,
    events,
    notes,
    times,
    locate,
    time,
    beat,
    length: start,
    seconds,
  }
}

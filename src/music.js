// PianoLens score profile: two piano staves, one voice per staff.
// Positions and durations use quarter notes. Octave lines affect engraving only.
const value = (node, key) => node.querySelector(key)?.textContent.trim()
const steps = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
export function readScore(source, id) {
  const doc = new DOMParser().parseFromString(source, 'application/xml')
  return parseScore(doc, id)
}
const signatures = [
  'Cb',
  'Gb',
  'Db',
  'Ab',
  'Eb',
  'Bb',
  'F',
  'C',
  'G',
  'D',
  'A',
  'E',
  'B',
  'F#',
  'C#',
]
const minorKeys = [
  'Ab',
  'Eb',
  'Bb',
  'F',
  'C',
  'G',
  'D',
  'A',
  'E',
  'B',
  'F#',
  'C#',
  'G#',
  'D#',
  'A#',
]
const lengths = {
  whole: 4,
  half: 2,
  quarter: 1,
  eighth: 0.5,
  '16th': 0.25,
  '32nd': 0.125,
}
export function parseScore(doc, id) {
  if (
    doc.documentElement.nodeName !== 'score-partwise' ||
    doc.querySelector('parsererror')
  )
    throw Error('MusicXML 格式有误')
  if (doc.querySelectorAll('score-partwise > part').length !== 1)
    throw Error('请整理为单个双谱表钢琴声部')
  if (doc.querySelector('repeat, ending, grace, time-modification, forward'))
    throw Error('请先展开反复、装饰音、连音组或跳过的时值')
  const edition = value(doc, 'movement-title') || ''
  const title =
    value(doc, 'work-title') || edition || id.replace(/\.musicxml$/, '')
  const composer = value(doc, 'creator[type="composer"]') || ''
  const arranger = value(doc, 'creator[type="arranger"]') || ''
  let fifths = 0,
    mode = ''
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
    const fail = (msg) => {
      throw Error('第 ' + (bars.length + 1) + ' 小节：' + msg)
    }
    const altered = [new Map(), new Map()]
    const bar = {
      idx: bars.length,
      start,
      seconds,
      events: [[], []],
      line: value(m, 'bar-style'),
    }
    for (const el of m.children) {
      const h = Number(value(el, 'staff') || 1) - 1
      if (h !== 0 && h !== 1) fail('谱表编号必须为 1 或 2')
      if (el.tagName === 'attributes') {
        if (el.querySelector('key')) {
          fifths = Number(value(el, 'fifths'))
          mode = value(el, 'mode') || ''
          if (!signatures[fifths + 7]) fail('不支持的调号')
        }
        division = Number(value(el, 'divisions') || division)
        beats = Number(value(el, 'beats') || beats)
        unit = Number(value(el, 'beat-type') || unit)
        if (
          !Number.isInteger(division) ||
          division <= 0 ||
          !Number.isInteger(beats) ||
          beats < 1 ||
          beats > 32 ||
          ![1, 2, 4, 8, 16].includes(unit)
        )
          fail('无效的 divisions 或拍号')
        for (const c of el.querySelectorAll('clef')) {
          const staff = Number(c.getAttribute('number') || 1) - 1
          const sign = value(c, 'sign')
          if (![0, 1].includes(staff) || !['F', 'G'].includes(sign))
            fail('只支持高音和低音谱号')
          clefs[staff] = sign === 'F' ? 'bass' : 'treble'
        }
      }
      if (el.tagName === 'direction') {
        bar.words = value(el, 'words') || bar.words
        const tempo =
          el.querySelector('sound[tempo]')?.getAttribute('tempo') ||
          value(el, 'per-minute')
        if (tempo) {
          if (!Number.isFinite(+tempo) || +tempo <= 0 || cursor !== 0)
            fail('速度需在小节开始处设置，且大于零')
          bar.tempo = bpm = Number(tempo)
        }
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
      if (!Number.isFinite(len) || len <= 0) fail('缺少有效时值')
      if (
        el.querySelector('chord') &&
        (!list.length || list.at(-1).len !== len)
      )
        fail('和弦时值不一致')
      const type = value(el, 'type')
      if (
        el.querySelectorAll('dot').length > 1 ||
        !lengths[type] ||
        lengths[type] * (el.querySelector('dot') ? 1.5 : 1) !== len
      )
        fail('音符类型与时值不符或不支持')
      if (!el.querySelector('chord')) {
        const last = list.at(-1)
        if (cursor !== (last ? last.t + last.len - start : 0))
          fail('双谱表起拍未对齐，请检查 backup 和声部')
        const e = {
          h,
          t: start + cursor,
          len,
          bar,
          pitches: [],
          type,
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
      if (
        e.tie !== !!el.querySelector('tie[type="start"]') ||
        e.tied !== !!el.querySelector('tie[type="stop"]')
      )
        fail('暂不支持和弦内部分音符单独延音')
      if (el.querySelector('rest')) continue
      if (!(step in steps) || !value(el, 'octave')) fail('音高信息不完整')
      const octave = +value(el, 'octave'),
        alter = Number(value(el, 'alter') || 0)
      const midi = 12 * (octave + 1) + steps[step] + alter
      if (
        !Number.isInteger(midi) ||
        midi < 21 ||
        midi > 108 ||
        Math.abs(alter) > 1
      )
        fail('音高不在支持范围内')
      // Track accidental state by staff and written register, including cancellations.
      const changed = (fifths > 0 ? 'FCGDAEB' : 'BEADGCF').slice(
        0,
        Math.abs(fifths),
      )
      const written = step + (octave - oct[h])
      const before =
        altered[h].get(written) ??
        (changed.includes(step) ? Math.sign(fifths) : 0)
      const accidental = ['flat', 'natural', 'sharp'][alter + 1]
      const explicit = value(el, 'accidental')
      if (explicit && explicit !== accidental) fail('临时记号与音高不符')
      altered[h].set(written, alter)
      e.pitches.push({
        midi,
        key: step.toLowerCase() + '/' + (octave - oct[h]),
        acc: explicit || (before !== alter && !e.tied ? accidental : null),
      })
      let n = open[h].get(midi)
      if (e.tied && (!n || n.end !== e.t)) fail('延音线与前一音符不匹配')
      if (e.tied && n) {
        n.end = e.t + len
      } else {
        if (n) fail('延音线缺少终点')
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
      key: signatures[fifths + 7],
      tonality:
        mode === 'minor'
          ? minorKeys[fifths + 7] + ' 小调'
          : mode === 'major'
            ? signatures[fifths + 7] + ' 大调'
            : '',
      clefs: [...clefs],
      oct: [...oct],
      dyn,
    })
    bars.push(bar)
    start += length
    seconds += (length * 60) / bpm
  }
  if (open.some((notes) => notes.size)) throw Error('存在未结束的延音线')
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
    composer,
    arranger,
    edition: edition !== title ? edition : '',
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

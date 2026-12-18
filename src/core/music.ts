import { segmentAt } from './timeline.ts'
import type { Bar, Note, ScoreEvent } from './model'
import { readHarmony } from './chords.ts'

// PianoLens score profile: two piano staves, up to two voices per staff.
// Positions and durations use quarter notes. Octave lines affect engraving only.
const value = (node: ParentNode, key: string) =>
  node.querySelector(key)?.textContent.trim()
const steps: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
}
export function readScore(source: string, id: string) {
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
const lengths: Record<string, number> = {
  whole: 4,
  half: 2,
  quarter: 1,
  eighth: 0.5,
  '16th': 0.25,
  '32nd': 0.125,
  '64th': 0.0625,
}
export function parseScore(doc: Document, id: string) {
  if (
    doc.documentElement.nodeName !== 'score-partwise' ||
    doc.querySelector('parsererror')
  )
    throw Error('MusicXML 格式有误')
  if (doc.querySelectorAll('score-partwise > part').length !== 1)
    throw Error('请整理为单个双谱表钢琴声部')
  if (doc.querySelector('repeat, ending, forward'))
    throw Error('请先展开反复或跳过的时值')
  const edition = value(doc, 'movement-title') || ''
  const title =
    value(doc, 'work-title') || edition || id.replace(/\.musicxml$/, '')
  const composer = value(doc, 'creator[type="composer"]') || ''
  const arranger = value(doc, 'creator[type="arranger"]') || ''
  let fifths = 0,
    mode = ''
  let division = 1,
    quarterBpm = 120,
    dyn = 'mp',
    start = 0,
    beats = 4,
    unit = 4,
    seconds = 0
  const clefs = ['treble', 'bass'],
    oct = [0, 0],
    bars: Bar[] = [],
    events: ScoreEvent[] = [],
    notes: Note[] = [],
    attacks: number[] = []
  const open = [new Map<string, Note>(), new Map<string, Note>()]
  const timeline: {
    start: number
    seconds: number
    quarterBpm: number
    pulseLength: number
  }[] = []
  for (const m of doc.querySelectorAll('part > measure')) {
    let cursor = 0
    const changes = new Map<number, number>()
    function fail(msg: string): never {
      throw Error('第 ' + (bars.length + 1) + ' 小节：' + msg)
    }
    const altered = [new Map(), new Map()]
    const bar: Bar = {
      length: 0,
      bpm: 0,
      quarterBpm,
      pulseLength: 1,
      pulseSymbol: '',
      pulses: 0,
      beats,
      unit,
      key: '',
      tonality: '',
      fifths,
      endClefs: [],
      dyn,
      idx: bars.length,
      start,
      seconds,
      events: [[], []],
      voices: [],
      directions: [],
      harmonies: [],
      clefs: [...clefs],
      oct: [...oct],
      octaveStop: [],
      changes: [[], []],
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
          const sign = value(c, 'sign') ?? ''
          if (![0, 1].includes(staff) || !['F', 'G'].includes(sign))
            fail('只支持高音和低音谱号')
          clefs[staff] = sign === 'F' ? 'bass' : 'treble'
          if (cursor === 0) bar.clefs[staff] = clefs[staff]
          else
            bar.changes[staff].push({ t: start + cursor, clef: clefs[staff] })
        }
      }
      if (el.tagName === 'harmony') {
        const offset = Number(value(el, 'offset') ?? 0) / division
        bar.harmonies.push(readHarmony(el, start + cursor + offset, fail))
      }
      if (el.tagName === 'direction') {
        const words = value(el, 'words')
        if (words) {
          const below = el.getAttribute('placement') === 'below'
          if (cursor || below) bar.directions.push({ words, cursor, below })
          else bar.words = words
        }
        // MusicXML sound tempo is always in quarters per minute, even
        // when the printed metronome counts dotted quarters.
        const met = el.querySelector('metronome')
        const perMinute = met && value(met, 'per-minute')
        const tempo =
          el.querySelector('sound[tempo]')?.getAttribute('tempo') ||
          (met &&
            perMinute &&
            Number(perMinute) *
              lengths[value(met, 'beat-unit') || 'quarter'] *
              (met.querySelector('beat-unit-dot') ? 1.5 : 1))
        if (tempo != null && tempo !== '') {
          if (!Number.isFinite(+tempo) || +tempo <= 0 || cursor !== 0)
            fail('速度需在小节开始处设置，且大于零')
          quarterBpm = Number(tempo)
          bar.tempo = quarterBpm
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
        if (wedge) {
          const type = wedge.getAttribute('type')
          if (type === 'stop' && bar.wedge) bar.wedge.end = cursor
          else bar.wedge = { type, cursor }
        }
      }
      // Standalone sound elements are playback cues, not printed metronomes.
      if (el.tagName === 'sound' && el.hasAttribute('tempo')) {
        const rate = Number(el.getAttribute('tempo'))
        if (!Number.isFinite(rate) || rate <= 0 || el.querySelector('offset'))
          fail('请在变速位置直接标注有效的播放速度')
        changes.set(cursor, rate)
      }
      const len = Number(value(el, 'duration')) / division
      if (el.tagName === 'backup') cursor -= len
      if (el.tagName !== 'note') continue
      // A stop only shortens the line if another note follows in this bar.
      if (cursor && bar.oct[h] && !oct[h]) bar.octaveStop[h] ??= start + cursor
      else bar.oct[h] = oct[h]
      const id = h + '/' + (value(el, 'voice') || '1')
      let voice = bar.voices.find((v) => v.id === id)
      if (!voice) {
        voice = { id, h, list: [], length: 0, graces: [] }
        bar.voices.push(voice)
      }
      const { list } = voice
      const grace = !!el.querySelector('grace')
      const modified = el.querySelector('time-modification')
      const tuplet = modified ? Number(value(modified, 'actual-notes')) : 0
      if (
        modified &&
        (![3, 5].includes(tuplet) ||
          Number(value(modified, 'normal-notes')) !== tuplet - 1)
      )
        fail('只支持三连音（3:2）及五连音（5:4）')
      const chord = !!el.querySelector('chord')
      const last = list.at(-1)
      if (grace && el.querySelector('rest, tie, time-modification'))
        fail('倚音不能包含休止、延音线或连音组')
      if (!grace && (!Number.isFinite(len) || len <= 0)) fail('缺少有效时值')
      if (
        chord &&
        (!last ||
          last.grace !== grace ||
          last.writtenLength !== (grace ? 0 : len) ||
          last.tuplet !== tuplet)
      )
        fail('和弦时值不一致')
      const measureRest = !!el.querySelector('rest[measure="yes"]')
      if (
        measureRest &&
        (cursor !== 0 ||
          grace ||
          chord ||
          tuplet ||
          el.querySelector('dot, tie'))
      )
        fail('整小节休止符必须从小节开头持续到结尾')
      const type = measureRest ? 'whole' : (value(el, 'type') ?? '')
      const tremolo = el.querySelector('tremolo')
      if (
        (chord && last?.tremolo) ||
        (tremolo &&
          ((tremolo.getAttribute('type') || 'single') !== 'single' ||
            !['1', '2', '3'].includes(tremolo.textContent.trim()) ||
            !['half', 'quarter'].includes(type) ||
            chord ||
            grace ||
            voice.graces.length ||
            (type === 'half' && el.querySelector('dot')) ||
            el.querySelector('rest, tie, time-modification')))
      )
        fail('仅支持不带延音线的二分、四分或附点四分单音震音（1–3 道斜线）')
      const expected = measureRest
        ? (beats * 4) / unit
        : lengths[type] *
          (el.querySelector('dot') ? 1.5 : 1) *
          (tuplet ? (tuplet - 1) / tuplet : 1)
      if (
        el.querySelectorAll('dot').length > 1 ||
        !lengths[type] ||
        (!grace && Math.abs(expected - len) > 1e-7)
      )
        fail('音符类型与时值不符或不支持')
      if (!chord) {
        if (Math.abs(cursor - voice.length) > 1e-7)
          fail('双谱表起拍未对齐，请检查 backup 和声部')
        // Grace notes share the start of the main note within this voice.
        const ornaments = grace ? [] : voice.graces
        const offset = voice.graces.reduce((sum, n) => sum + n.len, 0)
        if (
          ornaments.length &&
          (len <= offset || el.querySelector('rest, tie[type="stop"]'))
        )
          fail('倚音后需接时值足够的主音')
        const e: ScoreEvent = {
          h,
          clef: clefs[h],
          voice: id,
          grace,
          ornaments,
          triplet: tuplet === 3,
          tuplet,
          measureRest,
          hiddenRest:
            !!el.querySelector('rest') &&
            el.getAttribute('print-object') === 'no',
          tenuto: !!el.querySelector('tenuto'),
          writtenLength: grace ? 0 : len,
          t: start + cursor + offset,
          len: grace ? lengths[type] / 4 : len - offset,
          bar,
          pitches: [],
          type,
          dot: !!el.querySelector('dot'),
          fermata: !!el.querySelector('fermata'),
          tremolo: tremolo ? Number(tremolo.textContent) : 0,
          arp: !!el.querySelector('arpeggiate'),
          tie: false,
          tied: false,
          dyn,
        }
        if (grace) voice.graces.push(e)
        else voice.graces = []
        list.push(e)
        bar.events[h].push(e)
        events.push(e)
        voice.length += e.writtenLength
        // Snap to MusicXML ticks so repeated tuplets end on the same beat
        // as the other staff, including across a backup.
        cursor = Math.round((cursor + e.writtenLength) * division) / division
      }
      const e = list.at(-1)!,
        step = value(el, 'step') ?? ''
      if (el.querySelector('rest')) continue
      const tie = !!el.querySelector('tie[type="start"]')
      const tied = !!el.querySelector('tie[type="stop"]')
      e.tie ||= tie
      e.tied ||= tied
      if (!(step in steps) || !value(el, 'octave')) fail('音高信息不完整')
      const octave = Number(value(el, 'octave')),
        alter = Number(value(el, 'alter') || 0)
      const midi = 12 * (octave + 1) + steps[step] + alter
      if (
        !Number.isInteger(midi) ||
        midi < 21 ||
        midi > 108 ||
        !Number.isInteger(alter) ||
        alter < -2 ||
        alter > 1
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
      const accidental = ['flat-flat', 'flat', 'natural', 'sharp'][alter + 2]
      const explicit = value(el, 'accidental')
      if (explicit && explicit !== accidental) fail('临时记号与音高不符')
      altered[h].set(written, alter)
      const finger = value(el, 'notations > technical > fingering')
      if (finger && !/^[1-5](-[1-5])*$/.test(finger))
        fail('指法使用 1–5，轮指顺序用短横线连接')
      e.pitches.push({
        step,
        alter,
        octave,
        finger,
        midi,
        tie,
        tied,
        key: step.toLowerCase() + '/' + (octave - oct[h]),
        acc: explicit || (before !== alter && !tied ? accidental : null),
      })
      const tieId = id + '/' + midi
      let n = open[h].get(tieId)
      if (tied && (!n || Math.abs(n.end - e.t) > 1e-7))
        fail('延音线与前一音符不匹配')
      if (tied && n) {
        n.end = e.t + e.len
      } else if (e.tremolo) {
        // Keep one written note while playback and stepping follow each strike.
        if (n) fail('延音线缺少终点')
        const interval = 1 / 2 ** e.tremolo
        for (let i = 0; i < e.len / interval; i++) {
          const t = e.t + i * interval
          notes.push({ t, h, midi, end: t + interval, roll: 0, dyn })
          attacks.push(t)
        }
      } else {
        if (n) fail('延音线缺少终点')
        n = {
          t: e.t,
          h,
          midi,
          end: e.t + e.len,
          roll: e.arp ? e.pitches.length - 1 : 0,
          dyn,
        }
        notes.push(n)
        attacks.push(e.t)
      }
      if (tie && n) open[h].set(tieId, n)
      else open[h].delete(tieId)
    }
    const fullLength = (beats * 4) / unit
    const pickup = !bars.length && m.getAttribute('implicit') === 'yes'
    const length = pickup ? bar.voices[0]?.length : fullLength
    if (
      pickup &&
      (!(length > 0) || length > fullLength || !Number.isInteger(length))
    )
      fail('弱起小节应在拍号范围内，按完整四分音符计时')
    for (const h of [0, 1]) {
      for (const change of bar.changes[h]) {
        const note = bar.events[h].find(
          (e) => e.t === change.t && e.pitches.length,
        )
        if (!note) fail('小节内的谱号需放在音符前')
        note.newClef = change.clef
      }
      for (const e of bar.events[h]) {
        e.clef =
          bar.changes[h].findLast((c) => c.t <= e.t)?.clef || bar.clefs[h]
      }
      const staff = bar.voices.filter((v) => v.h === h)
      if (!staff.length || staff.length > 2) fail('每个谱表需要一至两个声部')
      for (const v of staff) {
        if (Math.abs(v.length - length) > 1e-7 || v.list.at(-1)?.grace)
          fail('请核对声部时值')
        for (let j = 0; j < v.list.length; j++) {
          const e = v.list[j]
          if (!e.tuplet) continue
          const group = v.list.slice(j, j + e.tuplet)
          if (
            group.length !== e.tuplet ||
            group.some((n) => n.tuplet !== e.tuplet)
          )
            fail('请核对连音分组')
          e.tupletStart = true
          j += e.tuplet - 1
        }
      }
    }
    const compound = unit === 8 && beats >= 6 && beats % 3 === 0
    const pulseLength = compound ? 1.5 : 4 / unit
    if (bar.tempo) bar.tempo = quarterBpm / pulseLength
    quarterBpm = changes.get(0) ?? quarterBpm
    const bpm = quarterBpm / pulseLength
    Object.assign(bar, {
      length,
      bpm,
      quarterBpm,
      pulseLength,
      pulseSymbol: compound
        ? '♩.'
        : ({ 2: '𝅗𝅥', 4: '♩', 8: '♪', 16: '𝅘𝅥𝅯' } as Record<number, string>)[
            unit
          ] || '1/' + unit,
      pulses: length / pulseLength,
      beats,
      unit,
      key: signatures[fifths + 7],
      tonality:
        mode === 'minor'
          ? minorKeys[fifths + 7] + ' 小调'
          : mode === 'major'
            ? signatures[fifths + 7] + ' 大调'
            : '',
      fifths,
      endClefs: [...clefs],
      dyn,
    })
    bar.harmonies.sort((a, b) => a.t - b.t)
    for (const [i, { t }] of bar.harmonies.entries()) {
      if (
        !(t >= start && t < start + length) ||
        (i && t === bar.harmonies[i - 1].t)
      )
        fail('和弦位置重复或超出小节')
    }
    bars.push(bar)
    // A tempo change on either staff affects both hands and the metronome.
    let position = 0
    changes.set(0, quarterBpm)
    for (const [at, rate] of [...changes].sort(([a], [b]) => a - b)) {
      if (at < 0 || at >= length) fail('播放速度标记超出小节范围')
      seconds += ((at - position) * 60) / quarterBpm
      timeline.push({
        start: start + at,
        seconds,
        quarterBpm: rate,
        pulseLength,
      })
      position = at
      quarterBpm = rate
    }
    start += length
    seconds += ((length - position) * 60) / quarterBpm
  }
  if (open.some((notes) => notes.size)) throw Error('存在未结束的延音线')
  if (!bars.length) throw Error('乐谱格式有误')
  const locate = segmentAt(bars, (b) => b.start)
  const segment = segmentAt(timeline, (b) => b.start)
  const byTime = segmentAt(timeline, (b) => b.seconds)
  const bpmAt = (t: number) => {
    const b = segment(t)
    return b.quarterBpm / b.pulseLength
  }
  const time = (t: number) => {
    const b = segment(t)
    return b.seconds + ((t - b.start) * 60) / b.quarterBpm
  }
  const beat = (s: number) => {
    const b = byTime(s)
    return b.start + ((s - b.seconds) * b.quarterBpm) / 60
  }
  // Two voices may share one piano key. Keep both written stems but
  // trigger the sample only once and let the longer voice ring.
  const strikes = new Map<string, Note>()
  for (const n of notes) {
    const key = [n.h, n.t, n.midi].join('/')
    const prev = strikes.get(key)
    if (!prev || prev.end < n.end) strikes.set(key, n)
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
    hasChords: bars.some((bar) => bar.harmonies.length),
    hasFingering: events.some((e) => e.pitches.some((p) => p.finger)),
    notes: [...strikes.values()],
    times,
    locate,
    bpmAt,
    time,
    beat,
    length: start,
    seconds,
  }
}

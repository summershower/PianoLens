// Each degree retains its diatonic spelling, even on a black key (e.g. B♭ in C7).
type Fail = (msg: string) => never
const types: Record<string, [string, string, (number | 'dim7')[]]> = {
  major: ['', '大三和弦', [0, 4, 7]],
  minor: ['m', '小三和弦', [0, 3, 7]],
  dominant: ['7', '属七和弦', [0, 4, 7, 10]],
  'major-seventh': ['maj7', '大七和弦', [0, 4, 7, 11]],
  'minor-seventh': ['m7', '小七和弦', [0, 3, 7, 10]],
  diminished: ['dim', '减三和弦', [0, 3, 6]],
  'diminished-seventh': ['dim7', '减七和弦', [0, 3, 6, 'dim7']],
  'half-diminished': ['m7♭5', '半减七和弦', [0, 3, 6, 10]],
  'major-sixth': ['6', '大六和弦', [0, 4, 7, 9]],
  'minor-sixth': ['m6', '小六和弦', [0, 3, 7, 9]],
  'dominant-ninth': ['9', '属九和弦', [0, 4, 7, 10, 14]],
  'major-ninth': ['maj9', '大九和弦', [0, 4, 7, 11, 14]],
  'minor-ninth': ['m9', '小九和弦', [0, 3, 7, 10, 14]],
  'major+9': ['add9', '大三和弦加九音', [0, 4, 7, 14]],
  'minor+9': ['madd9', '小三和弦加九音', [0, 3, 7, 14]],
  'augmented-seventh+♭9': ['7♯5♭9', '属七升五降九', [0, 4, 8, 10, 13]],
  'suspended-second+7': ['7sus2', '七和弦挂二', [0, 2, 7, 10]],
  'suspended-fourth+7': ['7sus4', '七和弦挂四', [0, 5, 7, 10]],
  'suspended-second': ['sus2', '挂二和弦', [0, 2, 7]],
  'suspended-fourth': ['sus4', '挂四和弦', [0, 5, 7]],
}
const degrees: Record<string, [number, string, number?]> = {
  0: [0, '根音'],
  2: [1, '大二度'],
  3: [2, '小三度'],
  4: [2, '大三度'],
  5: [3, '纯四度'],
  6: [4, '减五度'],
  7: [4, '纯五度'],
  8: [4, '增五度'],
  9: [5, '大六度'],
  dim7: [6, '减七度', 9],
  10: [6, '小七度'],
  11: [6, '大七度'],
  13: [8, '小九度'],
  14: [8, '大九度'],
}
const letters = 'CDEFGAB'
const natural = [0, 2, 4, 5, 7, 9, 11]
const fixedDo = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si']
function pitch(index: number, alter: number, fail: Fail) {
  if (index < 0 || !Number.isInteger(alter) || Math.abs(alter) > 2)
    fail('无效的和弦音高')
  const sign = (alter < 0 ? '♭' : '♯').repeat(Math.abs(alter))
  return {
    name: letters[index] + sign,
    syllable: sign + fixedDo[index],
    pc: (natural[index] + alter + 12) % 12,
  }
}

export function readHarmony(el: Element, t: number, fail: Fail) {
  const text = (key: string) => el.querySelector(key)?.textContent.trim()
  const readPitch = (tag: string) => {
    const step = text(tag + '-step')
    return pitch(
      step?.length === 1 ? letters.indexOf(step) : -1,
      Number(text(tag + '-alter') ?? 0),
      fail,
    )
  }
  let kind = text('kind') ?? ''
  // MusicXML added degrees are measured from the dominant scale (7 = minor seventh).
  if (el.querySelector('degree')) {
    const alter = Number(text('degree-alter'))
    if (
      el.querySelectorAll('degree').length !== 1 ||
      text('degree-type') !== 'add' ||
      ![0, -1].includes(alter)
    )
      fail('请核对和弦扩展音')
    kind += '+' + (alter === -1 ? '♭' : '') + text('degree-value')
  } else if (kind?.includes('+')) fail('请使用 degree 标记和弦扩展音')
  if (!Object.hasOwn(types, kind) || el.querySelectorAll('root').length !== 1)
    fail('请核对和弦类型或扩展音')
  const [suffix, quality, intervals] = types[kind]
  const root = readPitch('root')
  const notes = intervals.map((interval) => {
    const [delta, role, semitones = Number(interval)] = degrees[interval]
    const index = (letters.indexOf(root.name[0]) + delta) % 7
    const alter = ((root.pc + semitones - natural[index] + 18) % 12) - 6
    return { ...pitch(index, alter, fail), role, midi: 0 }
  })
  const inversion = Number(text('inversion') ?? 0)
  const bass = el.querySelector('bass') ? readPitch('bass') : notes[inversion]
  if (
    !bass ||
    (text('inversion') != null && notes[inversion]?.name !== bass.name)
  )
    fail('和弦转位与低音不匹配')
  const order = notes.findIndex((note) => note.name === bass.name)
  if (order === -1) notes.push({ ...bass, role: '低音', midi: 0 })
  // Compact example voicing, ascending from the written bass.
  for (const n of notes) n.midi = 48 + bass.pc + ((n.pc - bass.pc + 12) % 12)
  notes.sort((a, b) => a.midi - b.midi)
  const position =
    order < 0
      ? '低音 ' + bass.name
      : ['原位', '第一转位', '第二转位', '第三转位', '第四转位'][order]
  return {
    t,
    implied: el.getAttribute('type') === 'implied',
    symbol: root.name + suffix + (order === 0 ? '' : '/' + bass.name),
    description: root.name + ' ' + quality + ' · ' + position,
    notes,
  }
}

// Each degree retains its diatonic spelling, even on a black key (e.g. B♭ in C7).
const types = {
  major: ['', '大三和弦', [0, 4, 7]],
  minor: ['m', '小三和弦', [0, 3, 7]],
  dominant: ['7', '属七和弦', [0, 4, 7, 10]],
  'major-seventh': ['maj7', '大七和弦', [0, 4, 7, 11]],
  'minor-seventh': ['m7', '小七和弦', [0, 3, 7, 10]],
  'suspended-second': ['sus2', '挂二和弦', [0, 2, 7]],
  'suspended-fourth': ['sus4', '挂四和弦', [0, 5, 7]],
}
const degrees = {
  0: [0, '根音'],
  2: [1, '大二度'],
  3: [2, '小三度'],
  4: [2, '大三度'],
  5: [3, '纯四度'],
  7: [4, '纯五度'],
  10: [6, '小七度'],
  11: [6, '大七度'],
}
const letters = 'CDEFGAB'
const natural = [0, 2, 4, 5, 7, 9, 11]
const fixedDo = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si']
function pitch(index, alter, fail) {
  if (index < 0 || !Number.isInteger(alter) || Math.abs(alter) > 2)
    fail('无效的和弦音高')
  const sign = (alter < 0 ? '♭' : '♯').repeat(Math.abs(alter))
  return {
    name: letters[index] + sign,
    syllable: sign + fixedDo[index],
    pc: (natural[index] + alter + 12) % 12,
  }
}

export function readHarmony(el, t, fail) {
  const text = (key) => el.querySelector(key)?.textContent.trim()
  const readPitch = (tag) => {
    const step = text(tag + '-step')
    return pitch(
      step?.length === 1 ? letters.indexOf(step) : -1,
      Number(text(tag + '-alter') ?? 0),
      fail,
    )
  }
  const kind = text('kind')
  if (
    !Object.hasOwn(types, kind) ||
    el.querySelector('degree') ||
    el.querySelectorAll('root').length !== 1
  )
    fail('请核对和弦类型或扩展音')
  const [suffix, quality, intervals] = types[kind]
  const root = readPitch('root')
  const notes = intervals.map((interval) => {
    const [delta, role] = degrees[interval]
    const index = (letters.indexOf(root.name[0]) + delta) % 7
    const alter = ((root.pc + interval - natural[index] + 18) % 12) - 6
    return { ...pitch(index, alter, fail), role }
  })
  const inversion = Number(text('inversion') ?? 0)
  const bass = el.querySelector('bass') ? readPitch('bass') : notes[inversion]
  if (
    !bass ||
    (text('inversion') != null && notes[inversion]?.name !== bass.name)
  )
    fail('和弦转位与低音不匹配')
  const order = notes.findIndex((note) => note.name === bass.name)
  if (order === -1) notes.push({ ...bass, role: '低音' })
  // Compact example voicing, ascending from the written bass.
  for (const n of notes) n.midi = 48 + bass.pc + ((n.pc - bass.pc + 12) % 12)
  notes.sort((a, b) => a.midi - b.midi)
  const position =
    order < 0
      ? '低音 ' + bass.name
      : ['原位', '第一转位', '第二转位', '第三转位'][order]
  return {
    t,
    symbol: root.name + suffix + (order === 0 ? '' : '/' + bass.name),
    description: root.name + ' ' + quality + ' · ' + position,
    notes,
  }
}

import type { Pitch, Bar } from './model'
const letters = 'CDEFGAB'
const syllables = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si']
const sign = (n: number) => (n < 0 ? '♭' : '♯').repeat(Math.abs(n))

export function ledger(p: Pitch, clef: string) {
  // Test staff positions, not sounding pitch. The first space outside
  // either staff needs no ledger line, and an 8va changes only the register.
  const line = Number(p.key.split('/')[1]) * 7 + letters.indexOf(p.step)
  return clef === 'treble' ? line <= 28 || line >= 40 : line <= 16 || line >= 28
}

export function reading(p: Pitch, bar: Bar, mode: string) {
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

export function tappedPitch(p: Pitch, bar: Bar, mode: string) {
  const { text, dots } = reading(p, bar, mode)
  return text + (dots ? (dots > 0 ? '↑' : '↓').repeat(Math.abs(dots)) : '')
}

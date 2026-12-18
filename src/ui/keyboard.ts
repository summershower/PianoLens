import { $ } from './dom'
const keyNames = [
  'C',
  'C♯',
  'D',
  'D♯',
  'E',
  'F',
  'F♯',
  'G',
  'G♯',
  'A',
  'A♯',
  'B',
]
export const solfege = [
  'Do',
  'Di',
  'Re',
  'Ri',
  'Mi',
  'Fa',
  'Fi',
  'Sol',
  'Si',
  'La',
  'Li',
  'Ti',
]
export const keys: HTMLButtonElement[] = []
export function keyStyle(pos: number, black: boolean, count: number) {
  const left = ((pos - (black ? 0.31 : 0)) * 100) / count
  const width = ((black ? 0.62 : 1) * 100) / count
  return 'left:' + left + '%;width:' + width + '%'
}
export function keyboard(
  preview: (keys: number[]) => void,
  notice: (msg: string) => void,
) {
  let pos = 0
  for (let m = 21; m <= 108; m++) {
    const name = keyNames[m % 12],
      black = name.length > 1,
      oct = Math.floor(m / 12) - 1
    const b = (keys[m] = document.createElement('button'))
    b.className = 'key' + (black ? ' black' : '') + (m === 60 ? ' center' : '')
    b.style.cssText = keyStyle(pos, black, 52)
    b.setAttribute('aria-label', name + oct)
    b.onclick = () => {
      preview([m])
      notice(name + oct + (m === 60 ? ' · 中央 C' : ''))
    }
    if (!black) pos++
    $('#keys').append(b)
  }
}

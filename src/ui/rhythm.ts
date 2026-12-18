import type { Score, Bar } from '../core/model'
import type { Preferences } from '../storage/preferences'
import { gridTicks, rhythmBlocks, type Block } from '../core/rhythm'
const percent = (bar: Bar, t: number) =>
  ((t - bar.start) / bar.length) * 100 + '%'
export function rhythmView(root: HTMLElement, seek: (t: number) => void) {
  const plot = root.querySelector<HTMLElement>('.rhythm-plot')!
  const cursor = root.querySelector<HTMLElement>('.rhythm-cursor')!
  const grid = root.querySelector<HTMLElement>('.rhythm-grid')!
  const rows = [...root.querySelectorAll('.rhythm-hand')]
  let previous: Bar | undefined, division: number, blocks: Block[][]
  function draw(score: Score, bar: Bar, parts: number) {
    previous = bar
    division = parts
    blocks = rhythmBlocks(score, bar)
    root.querySelector<HTMLElement>('.rhythm-title')!.textContent =
      '第 ' + (bar.idx + 1) + ' 小节 · ' + bar.beats + '/' + bar.unit
    const tuplets = bar.events.flatMap((staff, h) =>
      [...new Set(staff.filter((e) => e.tupletStart).map((e) => e.tuplet))].map(
        (n) =>
          (h ? '左手' : '右手') +
          (({ 3: '三', 5: '五' } as Record<number, string>)[n] ?? n) +
          '连音',
      ),
    )
    const hint = root.querySelector<HTMLElement>('.tuplet-hint')!
    hint.textContent = tuplets.join(' · ')
    hint.hidden = !tuplets.length
    grid.replaceChildren()
    for (const tick of gridTicks(bar, parts)) {
      const line = document.createElement('span')
      line.className = tick.beat ? 'major-tick' : 'minor-tick'
      line.style.left = percent(bar, tick.t)
      line.textContent = tick.label
      if (tick.parts > 6 && !tick.beat) line.classList.add('dense')
      grid.append(line)
    }
    rows.forEach((row, h) => {
      row.replaceChildren()
      const count = Math.max(1, ...blocks[h].map((b) => b.lane + 1))
      if (!blocks[h].length) row.textContent = '休止'
      for (const block of blocks[h]) {
        const el = document.createElement('i')
        el.className = 'rhythm-note'
        el.classList.toggle('continued', block.tied)
        el.classList.toggle('extends', block.next)
        el.style.left = percent(bar, block.from)
        el.style.width = ((block.to - block.from) / bar.length) * 100 + '%'
        el.style.top = ((block.lane + 0.5) / count) * 100 + '%'
        block.el = el
        row.append(el)
      }
    })
  }
  plot.onclick = (ev) => {
    if (!previous) return
    const box = plot.getBoundingClientRect()
    const t =
      previous.start + (previous.length * (ev.clientX - box.left)) / box.width
    const candidates = blocks
      .flat()
      .filter((b) => !b.tied)
      .map((b) => b.from)
    const nearest = candidates.reduce(
      (a, b) => (Math.abs(t - a) < Math.abs(t - b) ? a : b),
      candidates[0] ?? previous.start,
    )
    seek(nearest)
  }
  return (score: Score, bar: Bar, prefs: Preferences, t: number) => {
    if (!prefs.rhythm) return
    if (previous !== bar || division !== prefs.division)
      draw(score, bar, prefs.division)
    cursor.style.left = percent(bar, t)
    rows.forEach((row, h) => {
      row.classList.toggle('muted', prefs.muted[h])
      for (const b of blocks[h])
        b.el!.classList.toggle('sounding', t >= b.from && t < b.to)
    })
  }
}

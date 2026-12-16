const epsilon = 1e-6
const divisions = [2, 3, 4, 5, 6, 8, 10, 12, 15, 16, 20, 24]

// Keep ornaments on the timeline without turning a grace note into a beat.
// A tuplet and straight notes may coexist on different staves.
function subdivision(bar, start, length) {
  const fractions = []
  let minimum = bar.unit === 8 && bar.pulseLength === 1.5 ? 3 : 2
  for (const staff of bar.events) {
    for (const e of staff) {
      if (e.grace) continue
      const end = e.t + e.len
      const at = end - e.writtenLength
      if (at >= start + length - epsilon || end <= start + epsilon) continue
      if (e.tremolo)
        minimum = Math.max(minimum, Math.round(length * 2 ** e.tremolo))
      for (const t of [at, end]) {
        const f = (t - start) / length
        if (f > epsilon && f < 1 - epsilon) fractions.push(f)
      }
    }
  }
  return (
    divisions.find(
      (n) =>
        n >= minimum &&
        (bar.pulseLength !== 1.5 || n % 3 === 0) &&
        fractions.every((f) => Math.abs(n * f - Math.round(n * f)) < epsilon),
    ) || minimum
  )
}

// Times are in quarters, shared by the visual grid and the audio scheduler.
export function gridTicks(bar, division = 0) {
  const ticks = []
  const pickup = Math.max(
    0,
    Math.round(((bar.beats * 4) / bar.unit - bar.length) / bar.pulseLength),
  )
  for (let i = 0; i < bar.pulses; i++) {
    const start = bar.start + i * bar.pulseLength
    const length = Math.min(bar.pulseLength, bar.start + bar.length - start)
    const n = division || subdivision(bar, start, length)
    for (let j = 0; j < n; j++) {
      ticks.push({
        t: start + (length * j) / n,
        beat: !j,
        accent: !i && !j && !pickup,
        label: !j
          ? String(i + 1 + pickup)
          : n === 2
            ? '&'
            : n === 4
              ? ['', 'e', '&', 'a'][j]
              : '·',
        parts: n,
      })
    }
  }
  return ticks
}

// Audio notes already merge ties and expand tremolos. A chord played as one
// gesture shares a block, while different release times get separate lanes.
export function rhythmBlocks(score, bar) {
  const start = bar.start,
    end = start + bar.length
  const blocks = [[], []]
  for (const n of score.notes) {
    if (n.end <= start + epsilon || n.t >= end - epsilon) continue
    const list = blocks[n.h]
    const from = Math.max(start, n.t),
      to = Math.min(end, n.end)
    const tied = n.t < start - epsilon
    const next = n.end > end + epsilon
    const existing = list.find(
      (b) =>
        b.from === from && b.to === to && b.tied === tied && b.next === next,
    )
    if (existing) existing.keys.push(n.midi)
    else list.push({ from, to, tied, next, keys: [n.midi] })
  }
  for (const list of blocks) {
    const ends = []
    list.sort((a, b) => a.from - b.from || b.to - a.to)
    for (const b of list) {
      let lane = 0
      while (ends[lane] > b.from + epsilon) lane++
      ends[lane] = b.to
      b.lane = lane
    }
  }
  return blocks
}

const percent = (bar, t) => ((t - bar.start) / bar.length) * 100 + '%'
export function rhythmView(root, seek) {
  const plot = root.querySelector('.rhythm-plot')
  const cursor = root.querySelector('.rhythm-cursor')
  const grid = root.querySelector('.rhythm-grid')
  const rows = [...root.querySelectorAll('.rhythm-hand')]
  let previous, division, blocks
  function draw(score, bar, parts) {
    previous = bar
    division = parts
    blocks = rhythmBlocks(score, bar)
    root.querySelector('.rhythm-title').textContent =
      '第 ' + (bar.idx + 1) + ' 小节 · ' + bar.beats + '/' + bar.unit
    const tuplets = bar.events.flatMap((staff, h) =>
      [...new Set(staff.filter((e) => e.tupletStart).map((e) => e.tuplet))].map(
        (n) => (h ? '左手' : '右手') + ({ 3: '三', 5: '五' }[n] ?? n) + '连音',
      ),
    )
    const hint = root.querySelector('.tuplet-hint')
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
  return (score, bar, prefs, t) => {
    if (!prefs.rhythm) return
    if (previous !== bar || division !== prefs.division)
      draw(score, bar, prefs.division)
    cursor.style.left = percent(bar, t)
    rows.forEach((row, h) => {
      row.classList.toggle('muted', prefs.muted[h])
      for (const b of blocks[h])
        b.el.classList.toggle('sounding', t >= b.from && t < b.to)
    })
  }
}

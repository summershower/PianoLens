import { createElement, Play, X } from 'lucide'
import type { Harmony } from '../core/model'
import type { Player } from '../audio/player'
import { keys, keyStyle } from './keyboard'
import { $ } from './dom'
export function panels(
  panel: HTMLElement,
  player: Player,
  clearNote: () => void,
  render: () => void,
  save: () => void,
) {
  let inspecting: HTMLElement | null = null
  const icon = (v: typeof Play) => createElement(v, { 'aria-hidden': 'true' })
  const clamp = (a: number, x: number, b: number) => Math.min(b, Math.max(a, x))
  function inspectChord(anchor: HTMLButtonElement, chord: Harmony) {
    player.stop()
    clearNote()
    render()
    save()
    const { symbol, description, notes } = chord
    const pitches = notes.map((n) => n.midi)
    const cells = notes
      .map(
        (n) =>
          `<div><b>${n.name}</b><span>${n.syllable}</span><small>${n.role}</small></div>`,
      )
      .join('')
    // Reuse the piano key styling, with two octaves even if the main keyboard is hidden.
    let pos = 0
    const piano = keys
      .slice(48, 72)
      .map((key, i) => {
        const black = key.classList.contains('black')
        const note = notes.find((n) => n.midi === i + 48)
        const style = keyStyle(pos, black, 14)
        if (!black) pos++
        const cls = 'key' + (black ? ' black' : '') + (note ? ' down' : '')
        return `<span class="${cls}" style="${style}">${note?.name || ''}</span>`
      })
      .join('')
    popup(
      anchor,
      `<strong>${symbol}</strong><span>${description}</span>`,
      `${chord.implied ? '<p>部分组成音由前后和声推断，试听时会补全。</p>' : ''}
     <div class="chord-notes">${cells}</div>
     <div class="chord-piano" aria-hidden="true">${piano}</div>
     <div class="group"><button id="together" class="primary">同时试听</button>
       <button id="broken">分解试听</button></div>`,
    )
    inspecting = anchor
    $('#keys').classList.add('inspecting')
    for (const m of pitches) keys[m].classList.add('chord-key')
    for (const [id, spacing] of [
      ['together', 0],
      ['broken', 0.36],
    ] as const) {
      const b = $('#' + id)
      b.prepend(icon(Play))
      b.onclick = () => player.preview(pitches, spacing)
    }
    $('#together').focus({ preventScroll: true })
  }
  function close() {
    if (inspecting) {
      player.stop()
      $('#keys').classList.remove('inspecting')
      for (const key of document.querySelectorAll('.chord-key'))
        key.classList.remove('chord-key')
      inspecting.focus({ preventScroll: true })
      inspecting = null
    }
    panel.classList.remove('chord-panel')
    panel.hidden = $('#shade').hidden = true
    panel.replaceChildren()
  }
  function popup(anchor: HTMLElement, title: string, html: string) {
    close()
    panel.classList.toggle('chord-panel', anchor.classList.contains('chord'))
    panel.hidden = $('#shade').hidden = false
    panel.innerHTML =
      '<h2>' + title + '<button aria-label="关闭"></button></h2>' + html
    const exit = panel.querySelector<HTMLButtonElement>('h2 button')!
    exit.append(icon(X))
    exit.onclick = close
    const box = anchor.getBoundingClientRect()
    const x = clamp(
      10,
      (box.left + box.right - panel.offsetWidth) / 2,
      innerWidth - panel.offsetWidth - 10,
    )
    panel.style.left = x + 'px'
    panel.style.top =
      clamp(
        8,
        box.top > innerHeight / 2
          ? box.top - panel.offsetHeight - 9
          : box.bottom + 9,
        innerHeight - panel.offsetHeight - 8,
      ) + 'px'
  }
  function buttons(
    values: string[],
    active: string | null,
    cb: (v: string, i: number) => void,
  ) {
    const line = $('#panel .group')
    values.forEach((v, i) => {
      const b = document.createElement('button')
      b.textContent = v
      b.classList.toggle('primary', v === active)
      b.onclick = () => cb(v, i)
      line.append(b)
    })
  }
  return { inspectChord, close, popup, buttons }
}

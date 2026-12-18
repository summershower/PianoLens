import { Play, Pause } from 'lucide'
import { icon } from './icons'
import { keys, solfege } from './keyboard'
import { $ } from './dom'
import type { Player } from '../audio/player'
import type { Score } from '../core/model'
import type { Preferences } from '../storage/preferences'
import type { DrawnBar, DrawnEvent, Layout } from '../renderer/layout'
import { fitSystems, positionAt } from '../renderer/engrave'
import type { rhythmView } from './rhythm'
export function playhead(
  player: Player,
  current: () => DrawnBar,
  drawRhythm: ReturnType<typeof rhythmView>,
  clearPreview: () => void,
  save: () => void,
) {
  const main = $('main'),
    container = $('#score'),
    elapsedLabel = $('time:first-child'),
    progress = $<HTMLInputElement>('#progress')
  let held: DrawnEvent[] = [],
    lastBar: DrawnBar | null,
    previousPlay: boolean,
    activeKeys: HTMLButtonElement[] = [],
    lastBeat = -1,
    lastCursor: HTMLButtonElement | undefined,
    activeChord: HTMLButtonElement | undefined
  const clock = (sec: number) =>
    Math.floor(sec / 60) + ':' + String(Math.floor(sec % 60)).padStart(2, '0')
  const pressed = (id: string, on: boolean) =>
    $('#' + id).setAttribute('aria-pressed', String(on))
  let fitKey: string, fitRow: HTMLElement
  function fitScore(drawing: Layout, prefs: Preferences) {
    const key = [
      main.clientHeight,
      prefs.rhythm,
      prefs.reading,
      prefs.scope,
      prefs.chords,
      prefs.fingering,
    ].join('/')
    if (fitKey === key && fitRow === drawing.bars[0].row) return
    fitRow = drawing.bars[0].row
    fitKey = key
    fitSystems(container, main.clientHeight, prefs)
  }
  function sync(
    score: Score,
    drawing: Layout,
    prefs: Preferences,
    loopA: number | null,
  ) {
    for (const [k, v] of Object.entries({
      practice: !prefs.concert,
      concert: prefs.concert,
      lh: !prefs.muted[1],
      rh: !prefs.muted[0],
      loop: !!prefs.loop || !!loopA,
      metro: prefs.metro,
      keyboard: prefs.keyboard,
      fingering: prefs.fingering,
      chords: prefs.chords,
      reading: prefs.reading !== 'off',
      rhythm: prefs.rhythm,
      'one-bar':
        prefs.loop?.[0] === current().idx + 1 &&
        prefs.loop[1] === current().idx + 1,
    }))
      pressed(k, v)
    document.body.classList.toggle('with-rhythm', prefs.rhythm)
    $<HTMLSelectElement>('#division').value = String(prefs.division)
    $<HTMLSelectElement>('#rhythm-click').value = !prefs.metro
      ? 'off'
      : prefs.subdivide
        ? 'grid'
        : 'beat'
    $('#chords').hidden = !score.hasChords
    container.classList.toggle('show-chords', prefs.chords && score.hasChords)
    $('#fingering').hidden = !score.hasFingering
    $('#zoom').textContent = prefs.zoom + '%'
    $<HTMLButtonElement>('#minus').disabled = prefs.zoom <= 70
    $<HTMLButtonElement>('#plus').disabled = prefs.zoom >= 170
    $('#speed b').textContent = prefs.speed + '%'
    $('#keys').hidden = $('#labels').hidden = !prefs.keyboard
    $('#rhythm-panel').hidden = !prefs.rhythm
    fitScore(drawing, prefs)
    $('#loop span').textContent = prefs.loop ? prefs.loop.join('–') : '循环'
    keys.forEach((b, m) => {
      b.textContent = [
        m % 12 === 0 ? b.ariaLabel : '',
        b.ariaLabel,
        solfege[m % 12],
        '',
      ][prefs.labels]
    })
    for (const bar of drawing.bars)
      bar.hit.classList.toggle(
        'looped',
        (!!prefs.loop &&
          bar.idx >= prefs.loop[0] - 1 &&
          bar.idx < prefs.loop[1]) ||
          bar.idx === (loopA ?? 0) - 1,
      )
    player.volume()
    lastBeat = -1
  }
  const cursor = document.createElement('span')
  cursor.className = 'cursor'
  function scrollToBar(b: DrawnBar, smooth = true) {
    const m = main.getBoundingClientRect(),
      r = b.row.getBoundingClientRect()
    const showTitle =
      b.idx === 0 && main.scrollTop + r.bottom - m.top <= m.height
    if (showTitle || r.top < m.top - 1 || r.bottom > m.bottom + 2)
      main.scrollTo({
        top: showTitle
          ? 0
          : main.scrollTop +
            r.top -
            m.top +
            Math.max(-6, (r.height - m.height) / 2),
        behavior: smooth ? 'smooth' : 'instant',
      })
  }
  function render(
    score: Score,
    prefs: Preferences,
    previewNote: DrawnEvent | null,
  ) {
    const t = player.pos,
      bar = current()
    drawRhythm(score, bar, prefs, t)
    if (previousPlay !== player.playing) {
      previousPlay = player.playing
      const b = $('#play')
      b.ariaLabel = b.title = previousPlay ? '暂停' : '播放'
      b.replaceChildren(icon(previousPlay ? Pause : Play))
      if (previousPlay) {
        clearPreview()
        previewNote = null
        scrollToBar(bar)
      }
    }
    if (lastBar !== bar || lastCursor !== bar.hit) {
      lastCursor?.classList.remove('active')
      bar.hit.classList.add('active')
      bar.hit.append(cursor)
      if (prefs.follow && lastBar?.row !== bar.row) scrollToBar(bar, !!lastBar)
      lastBar = bar
      lastCursor = bar.hit
      lastBeat = -1
      $('#location strong').textContent = String(bar.idx + 1)
      $('#beats').innerHTML = '<i></i>'.repeat(bar.pulses)
      save()
    }
    const beat = Math.floor((t - bar.start) / bar.pulseLength)
    const bpm = Math.round((score.bpmAt(t) * prefs.speed) / 100) + ' BPM'
    if ($('#speed span').textContent !== bpm) $('#speed span').textContent = bpm
    if (beat !== lastBeat) {
      lastBeat = beat
      Array.from($('#beats').children).forEach((dot, i) =>
        dot.classList.toggle('on', i === beat),
      )
      $('time:last-child').textContent = clock(
        (score.seconds * 100) / prefs.speed,
      )
    }
    const sec = score.time(t)
    const elapsed = clock((sec * 100) / prefs.speed)
    if (elapsedLabel.textContent !== elapsed) elapsedLabel.textContent = elapsed
    progress.value = String((sec / score.seconds) * 10000)
    progress.style.setProperty('--pct', (sec / score.seconds) * 100 + '%')
    $('#count').hidden = !player.count
    if (player.count) $('#count').textContent = String(player.count)
    cursor.style.left = ((positionAt(bar, t) - bar.x) / bar.w) * 100 + '%'
    const chord = bar.harmonies.findLast((c) => c.t <= t)?.button
    if (chord !== activeChord) {
      activeChord?.removeAttribute('aria-current')
      chord?.setAttribute('aria-current', 'true')
      activeChord = chord
    }
    const at = previewNote
      ? [previewNote]
      : bar.events
          .flat()
          .filter(
            (e) =>
              e.t <= t &&
              e.t + e.len > t &&
              e.pitches.length &&
              !prefs.muted[e.h],
          )
    if (
      held.length !== at.length ||
      held.some((e, i) => e !== at[i]) ||
      (held[0]?.el && !held[0].el.classList.contains('lit'))
    ) {
      held.forEach((e) => e.el?.classList.remove('lit'))
      activeKeys.forEach((k) =>
        k.classList.remove('down', 'leftKey', 'rightKey'),
      )
      activeKeys = []
      held = at
      at.forEach((e) => {
        e.el?.classList.add('lit')
        e.el?.style.setProperty('--note', e.h ? 'var(--blue)' : 'var(--orange)')
        e.pitches.forEach(({ midi }) => {
          const k = keys[midi]
          if (!k) return
          k.classList.add('down', e.h ? 'leftKey' : 'rightKey')
          activeKeys.push(k)
        })
      })
    }
  }

  return { fitScore, sync, scrollToBar, render }
}

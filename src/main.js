import './style.css'
import {
  createElement,
  Library,
  ChevronDown,
  BookOpen,
  ChartNoAxesColumn,
  CircleHelp,
  AudioLines,
  Minus,
  Plus,
  Settings2,
  Maximize,
  Minimize,
  SlidersVertical,
  KeyboardMusic,
  Music,
  Hand,
  Gauge,
  ChevronUp,
  SkipBack,
  ChevronLeft,
  Play,
  Pause,
  ChevronRight,
  SkipForward,
  Repeat2,
  Metronome,
  X,
} from 'lucide'
import {
  makeLibrary,
  songKey,
  write,
  preferences,
  recordSong,
  urlEntry,
  initialEntries,
  loadSong,
  credits,
} from './library'
import { tappedPitch } from './reading'
import { rhythmView } from './rhythm'
import { engrave, fitSystems, positionAt, showAnnotations } from './engrave'
import { Player } from './audio'
const icons = {
  Library,
  ChevronDown,
  BookOpen,
  ChartNoAxesColumn,
  CircleHelp,
  AudioLines,
  Minus,
  Plus,
  Settings2,
  Maximize,
  SlidersVertical,
  KeyboardMusic,
  Music,
  Hand,
  Gauge,
  ChevronUp,
  SkipBack,
  ChevronLeft,
  Play,
  ChevronRight,
  SkipForward,
  Repeat2,
  Metronome,
  X,
}
const $ = (s) => document.querySelector(s)
const icon = (v) => createElement(v, { 'aria-hidden': 'true' })
document
  .querySelectorAll('[data-i]')
  .forEach((i) => i.replaceWith(icon(icons[i.dataset.i])))
for (const b of document.querySelectorAll('button[aria-label]'))
  b.title = b.ariaLabel
let score, prefs, pending
const library = makeLibrary(switchSong)
const main = $('main'),
  panel = $('#panel'),
  container = $('#score')
const player = new Player(render, notice)
const current = () => score.locate(player.pos)
const drawRhythm = rhythmView($('#rhythm-panel'), (t) => {
  go(t)
  if (!player.playing) {
    const notes = score.notes.filter(
      (n) => Math.abs(n.t - t) < 1e-6 && !prefs.muted[n.h],
    )
    if (notes.length) player.preview(notes.map((n) => n.midi))
  }
})
let flash,
  held = [],
  lastBar,
  previousPlay,
  activeKeys = [],
  lastBeat = -1,
  lastCursor,
  activeChord,
  inspecting,
  previewNote,
  loopA
function notice(text) {
  clearTimeout(flash)
  $('#notice').textContent = text
  $('#notice').hidden = false
  flash = setTimeout(() => ($('#notice').hidden = true), 2100)
}
function save() {
  if (score)
    write(songKey(score.id), {
      ...prefs,
      pos: player.pos,
      measure: current().idx + 1,
    })
}
function setBusy(busy) {
  document.body.classList.toggle('busy', busy)
  for (const el of [main, $('footer'), $('.modes'), $('.right')])
    el.inert = busy || !score
  $('#library').disabled = busy
  $('#loading').hidden = !busy
}
async function switchSong(entry) {
  pending?.abort()
  const request = (pending = new AbortController())
  close()
  player.stop()
  if (score) {
    save()
    render()
  }
  setBusy(true)
  let success = false
  const timeout = setTimeout(() => request.abort(), 30000)
  try {
    const next = await loadSong(entry, request.signal)
    if (pending !== request) return
    const settings = preferences(next)
    // Engraving builds a fragment first. Keep the current piece if a new one fails.
    $('article').hidden = false
    engrave(container, next, settings.zoom, select, settings, inspectChord)
    score = next
    prefs = settings
    prefs.openedAt = Date.now()
    player.setScore(score, prefs)
    previewNote = loopA = lastBar = wasPlaying = null
    main.scrollTop = 0
    $('#empty').hidden = true
    $('h1').textContent = score.title
    $('#byline').textContent = credits(score)
    $('#byline').hidden = !credits(score)
    document.title = score.title + ' · PianoLens'
    $('#location em').textContent = score.bars.length
    recordSong(score.id)
    sync()
    scrollToBar(current(), false)
    success = true
  } catch (err) {
    if (pending !== request) return
    console.warn('曲谱加载失败', entry.id, err)
    notice('《' + entry.title + '》加载失败，请重试')
    if (score) recordSong(score.id)
    else $('article').hidden = true
  } finally {
    clearTimeout(timeout)
    if (pending === request) {
      pending = null
      setBusy(false)
    }
  }
  return success
}
async function start() {
  const choices = initialEntries()
  for (const entry of choices) {
    const ok = await switchSong(entry)
    if (ok !== false) return
  }
  $('article').hidden = true
  $('#empty').hidden = false
  $('#empty p').textContent = choices.length
    ? '未能加载曲谱，请检查网络后重试。'
    : '曲谱库暂时为空。'
  $('#retry').hidden = !choices.length
  setBusy(false)
}

const clock = (sec) =>
  Math.floor(sec / 60) + ':' + String(Math.floor(sec % 60)).padStart(2, '0')
const clamp = (a, x, b) => Math.min(b, Math.max(a, x))
const pressed = (id, on) => $('#' + id).setAttribute('aria-pressed', on)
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
const solfege = [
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
const keys = []
function keyStyle(pos, black, count) {
  const left = ((pos - (black ? 0.31 : 0)) * 100) / count
  const width = ((black ? 0.62 : 1) * 100) / count
  return 'left:' + left + '%;width:' + width + '%'
}
function keyboard() {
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
      previewNote = null
      player.preview([m])
      notice(name + oct + (m === 60 ? ' · 中央 C' : ''))
    }
    if (!black) pos++
    $('#keys').append(b)
  }
}
let fitKey, fitRow
function fitScore() {
  if (!score) return
  const key = [
    main.clientHeight,
    prefs.rhythm,
    prefs.reading,
    prefs.scope,
    prefs.chords,
    prefs.fingering,
  ].join('/')
  if (fitKey === key && fitRow === score.bars[0].row) return
  fitRow = score.bars[0].row
  fitKey = key
  fitSystems(container, main.clientHeight, prefs)
}
function sync() {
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
  $('#division').value = prefs.division
  $('#rhythm-click').value = !prefs.metro
    ? 'off'
    : prefs.subdivide
      ? 'grid'
      : 'beat'
  $('#chords').hidden = !score.hasChords
  container.classList.toggle('show-chords', prefs.chords && score.hasChords)
  $('#fingering').hidden = !score.hasFingering
  $('#zoom').textContent = prefs.zoom + '%'
  $('#minus').disabled = prefs.zoom <= 70
  $('#plus').disabled = prefs.zoom >= 170
  $('#speed b').textContent = prefs.speed + '%'
  $('#keys').hidden = $('#labels').hidden = !prefs.keyboard
  $('#rhythm-panel').hidden = !prefs.rhythm
  fitScore()
  $('#loop span').textContent = prefs.loop ? prefs.loop.join('–') : '循环'
  keys.forEach((b, m) => {
    b.textContent = [
      m % 12 === 0 ? b.ariaLabel : '',
      b.ariaLabel,
      solfege[m % 12],
      '',
    ][prefs.labels]
  })
  for (const bar of score.bars)
    bar.hit.classList.toggle(
      'looped',
      (!!prefs.loop &&
        bar.idx >= prefs.loop[0] - 1 &&
        bar.idx < prefs.loop[1]) ||
        bar.idx === loopA - 1,
    )
  player.volume()
  lastBeat = -1
  render()
  save()
}
const cursor = document.createElement('span')
cursor.className = 'cursor'
function scrollToBar(b, smooth = true) {
  const m = main.getBoundingClientRect(),
    r = b.row.getBoundingClientRect()
  if (r.top < m.top - 1 || r.bottom > m.bottom + 2)
    main.scrollTo({
      top:
        b.idx === 0 && main.scrollTop + r.bottom - m.top <= m.height
          ? 0
          : main.scrollTop +
            r.top -
            m.top +
            Math.max(-6, (r.height - m.height) / 2),
      behavior: smooth ? 'smooth' : 'instant',
    })
}
function render() {
  const t = player.pos,
    bar = current()
  drawRhythm(score, bar, prefs, t)
  if (previousPlay !== player.playing) {
    previousPlay = player.playing
    const b = $('#play')
    b.ariaLabel = b.title = previousPlay ? '暂停' : '播放'
    b.replaceChildren(icon(previousPlay ? Pause : Play))
    if (previousPlay) {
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
    $('#location strong').textContent = bar.idx + 1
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
  $('time:first-child').textContent = clock((sec * 100) / prefs.speed)
  $('#progress').value = (sec / score.seconds) * 10000
  $('#progress').style.setProperty('--pct', (sec / score.seconds) * 100 + '%')
  $('#count').hidden = !player.count
  $('#count').textContent = player.count || ''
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
    activeKeys.forEach((k) => k.classList.remove('down', 'leftKey', 'rightKey'))
    activeKeys = []
    held = at
    at.forEach((e) => {
      e.el?.classList.add('lit')
      e.el?.style.setProperty('--note', e.h ? '#2178e4' : '#e47820')
      e.pitches.forEach(({ midi }) => {
        const k = keys[midi]
        if (!k) return
        k.classList.add('down', e.h ? 'leftKey' : 'rightKey')
        activeKeys.push(k)
      })
    })
  }
}
function layout() {
  const bar = current()
  engrave(container, score, prefs.zoom, select, prefs, inspectChord)
  sync()
  scrollToBar(bar, false)
}
function go(t, play = player.playing) {
  previewNote = null
  if (prefs.loop && (t < player.range[0] || t >= player.range[1]))
    prefs.loop = null
  player.jump(t, play)
  sync()
  scrollToBar(current())
}
function select(bar, note) {
  if (loopA === -1) {
    loopA = bar.idx + 1
    sync()
    notice('点选结束小节 B')
    return
  }
  if (loopA) {
    prefs.loop = [loopA, bar.idx + 1].sort((a, b) => a - b)
    loopA = null
    go(player.range[0], false)
    notice('循环第 ' + prefs.loop.join(' – ') + ' 小节')
    return
  }
  if (!note || player.playing) {
    go(note?.t ?? bar.start)
    return
  }
  go(note.t, false)
  previewNote = note
  player.preview(note.pitches.map((p) => p.midi))
  notice(
    (note.h ? '左手' : '右手') +
      ' · ' +
      note.pitches
        .map((p) => {
          const finger = prefs.fingering && p.finger
          const name = tappedPitch(p, bar, prefs.reading)
          return name + (finger ? '（' + finger + ' 指）' : '')
        })
        .join('  '),
  )
}
function step(direction) {
  const times = score.times.filter(
    (t) => t >= player.range[0] && t < player.range[1],
  )
  if (!times.length) return
  const t =
    direction === 1
      ? (times.find((v) => v > player.pos + 0.001) ?? times[0])
      : (times
          .slice()
          .reverse()
          .find((v) => v < player.pos - 0.001) ?? times.at(-1))
  go(t, false)
  const notes = score.notes.filter((n) => n.t === t && !prefs.muted[n.h])
  player.preview(notes.map((n) => n.midi))
  notice(notes.map((n) => keys[n.midi].ariaLabel).join('  ') || '当前声部休止')
}
function setMode(concert) {
  if (prefs.concert === concert) return
  prefs.concert = concert
  prefs.speed = concert ? 100 : 50
  prefs.metro = false
  if (player.playing) player.play(false)
  sync()
  notice(concert ? '演奏模式 · 原速与力度变化' : '练习模式 · 半速与稳定节拍')
}
function inspectChord(anchor, chord) {
  player.stop()
  previewNote = null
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
  ]) {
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
function popup(anchor, title, html) {
  close()
  panel.classList.toggle('chord-panel', anchor.classList.contains('chord'))
  panel.hidden = $('#shade').hidden = false
  panel.innerHTML =
    '<h2>' + title + '<button aria-label="关闭"></button></h2>' + html
  const exit = panel.querySelector('h2 button')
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
function buttons(values, active, cb) {
  const line = $('#panel .group')
  values.forEach((v, i) => {
    const b = document.createElement('button')
    b.textContent = v
    b.classList.toggle('primary', v === active)
    b.onclick = () => cb(v, i)
    line.append(b)
  })
}
function speed() {
  popup(
    $('#speed'),
    '播放速度',
    '<label class="line">相对原速 <b id="percent"></b></label><input aria-label="速度百分比" type="range" min="10" max="150" id="rate"><div class="group"></div><label class="line">当前 BPM<input type="number" inputmode="numeric" id="bpm"></label><p>按百分比保留原谱中的变速，音高不变。</p>',
  )
  const refresh = () => {
    $('#rate').value = prefs.speed
    $('#percent').textContent = prefs.speed + '%'
    $('#bpm').value = Math.round((score.bpmAt(player.pos) * prefs.speed) / 100)
    panel
      .querySelectorAll('.group button')
      .forEach((b) =>
        b.classList.toggle('primary', parseInt(b.textContent) === prefs.speed),
      )
  }
  const adjust = (v) => {
    prefs.speed = clamp(10, Math.round(v * 10) / 10, 150)
    if (player.playing) player.play(false)
    sync()
    refresh()
  }
  buttons(
    [25, 50, 75, 100, 125].map((v) => v + '%'),
    null,
    (v) => adjust(parseInt(v)),
  )
  refresh()
  $('#rate').oninput = (e) => ($('#percent').textContent = e.target.value + '%')
  $('#rate').onchange = (e) => adjust(+e.target.value)
  $('#bpm').onchange = (e) => adjust((+e.target.value * 100) / score.bpmAt(player.pos))
}
function chooseBar(loop) {
  const opts = score.bars
    .map((b) => '<option>' + (b.idx + 1) + '</option>')
    .join('')
  popup(
    loop ? $('#loop') : $('#location'),
    loop ? '小节循环' : '跳转到小节',
    '<div class="line"><label>' +
      (loop ? '起点 A' : '小节') +
      ' <select id="start">' +
      opts +
      '</select></label>' +
      (loop
        ? '<label>终点 B <select id="end">' + opts + '</select></label>'
        : '') +
      '</div><button class="wide" id="apply">' +
      (loop ? '设为循环区间' : '跳转') +
      '</button>' +
      (loop
        ? '<div class="group"><button id="pick">在谱上点选 A 和 B</button>' +
          (prefs.loop ? '<button id="reset">关闭循环</button>' : '') +
          '</div>'
        : ''),
  )
  $('#start').value =
    prefs.loop?.[0] && loop ? prefs.loop[0] : current().idx + 1
  if (loop) {
    $('#end').value =
      prefs.loop?.[1] || Math.min(score.bars.length, current().idx + 4)
    $('#pick').onclick = () => {
      player.stop()
      prefs.loop = null
      loopA = -1
      close()
      sync()
      notice('点选起始小节 A · 再按循环取消')
    }
    if ($('#reset'))
      $('#reset').onclick = () => {
        prefs.loop = null
        close()
        sync()
        if (player.playing) player.play(false)
      }
  }
  $('#apply').onclick = () => {
    const a = +$('#start').value
    if (loop) prefs.loop = [a, +$('#end').value].sort((x, y) => x - y)
    close()
    go(loop ? player.range[0] : score.bars[a - 1].start)
  }
}
function settings() {
  popup(
    $('#settings'),
    '练习设置',
    '<label class="line">播放前预备一小节<input type="checkbox" id="countIn"></label><label class="line">跟随播放自动滚谱<input type="checkbox" id="follow"></label><p>点音符试听，点小节空白处定位。播放键两侧的箭头可逐音前进或后退，带竖线的按钮切换小节。</p><p>空格播放或暂停，方向键逐音试听。双击标题回到开头。</p><p>钢琴音源 · Salamander Grand Piano<br>Alexander Holm · CC BY 3.0</p>',
  )
  for (const k of ['countIn', 'follow']) {
    $('#' + k).checked = prefs[k]
    $('#' + k).onchange = (e) => {
      prefs[k] = e.target.checked
      save()
    }
  }
}
function readingMenu() {
  const bar = current()
  const key = bar.key.replace('#', '♯').replace('b', '♭')
  popup(
    $('#reading'),
    '识谱辅助',
    `
    <div class="reading-menu">
      <div class="line">标记方式</div>
      <div class="group" id="notation">
        <button value="off">关闭</button><button value="name">音名</button>
        <button value="fixed">固定唱名</button><button value="number">简谱</button>
      </div>
      <div id="scope">
        <button value="all">全部音符</button><button value="ledger">仅加线音</button>
        <button value="altered">仅升降音</button><button value="tap">点按查看</button>
      </div>
      <p id="reading-tip"></p>
      <button class="wide" id="reading-done">完成</button>
    </div>`,
  )
  const refresh = () => {
    for (const b of panel.querySelectorAll('#notation button'))
      b.setAttribute('aria-pressed', b.value === prefs.reading)
    for (const b of panel.querySelectorAll('#scope button')) {
      b.disabled = prefs.reading === 'off'
      b.setAttribute('aria-pressed', b.value === prefs.scope)
    }
    $('#reading-tip').textContent =
      {
        off: '选择一种标记方式，随时可以切回原谱。',
        name: '保留原谱的升降记号，中央 C 标为 C4。',
        fixed: '固定唱名用 Do 表示 C，Si 表示 B。',
        number:
          '本小节 1 = ' + key + '，小调主音为 6。上、下点表示高、低八度。',
      }[prefs.reading] +
      (prefs.scope === 'tap' && prefs.reading !== 'off'
        ? ' 暂停后点按音符查看。'
        : '')
  }
  for (const b of panel.querySelectorAll('#notation button, #scope button')) {
    b.onclick = () => {
      preserveLine(() => {
        prefs[b.parentElement.id === 'notation' ? 'reading' : 'scope'] = b.value
        showAnnotations(container, score, prefs)
      })
      refresh()
    }
  }
  $('#reading-done').onclick = close
  refresh()
}
function toggleRhythm() {
  prefs.rhythm = !prefs.rhythm
  if (player.playing && prefs.metro && prefs.subdivide) player.play(false)
  sync()
  scrollToBar(current(), false)
}
$('#division').onchange = (e) => {
  prefs.division = +e.target.value
  if (player.playing && prefs.metro && prefs.subdivide) player.play(false)
  sync()
}
$('#rhythm-click').onchange = (e) => {
  prefs.metro = e.target.value !== 'off'
  prefs.subdivide = e.target.value === 'grid'
  if (player.playing) player.play(false)
  sync()
}
const actions = {
  reading: readingMenu,
  rhythm: toggleRhythm,
  'rhythm-close': toggleRhythm,
  'rhythm-help': () =>
    popup(
      $('#rhythm-help'),
      '读懂节奏图',
      '<p>橙色是右手，蓝色是左手。圆点表示落键，横条表示保持，空白表示休止。没有圆点的横条从上一小节延续。</p><p>上下对齐的圆点同时弹。点时间轴定位到附近的落键，暂停时可试听。横向距离表示拍数。</p><p>自动网格按拍细分，复拍子按附点四分音符计拍。选择「跟随网格」可听细分拍，收起面板后只响正拍。</p>',
    ),
  'one-bar': () => {
    const n = current().idx + 1
    loopA = null
    if (prefs.loop?.[0] === n && prefs.loop[1] === n) {
      prefs.loop = null
      if (player.playing) player.play(false)
      sync()
    } else {
      prefs.loop = [n, n]
      go(current().start)
    }
  },
  shade: close,
  practice: () => setMode(false),
  concert: () => setMode(true),
  play: () => {
    if (player.playing) {
      player.stop()
      sync()
    } else player.play()
  },
  prev: () => step(-1),
  next: () => step(1),
  back: () => go(score.bars[Math.max(0, current().idx - 1)].start),
  forward: () =>
    go(score.bars[Math.min(score.bars.length - 1, current().idx + 1)].start),
  lh: () => toggleHand(1),
  rh: () => toggleHand(0),
  minus: () => {
    prefs.zoom -= 10
    layout()
  },
  plus: () => {
    prefs.zoom += 10
    layout()
  },
  zoom: () => {
    prefs.zoom = 100
    layout()
  },
  metro: () => {
    prefs.metro = !prefs.metro
    if (player.playing) player.play(false)
    sync()
    notice('节拍器已' + (prefs.metro ? '开启' : '关闭'))
  },
  fingering: () => toggleAnnotation('fingering'),
  chords: () => toggleAnnotation('chords'),
  keyboard: () => {
    prefs.keyboard = !prefs.keyboard
    sync()
    scrollToBar(current())
  },
  labels: () => {
    popup($('#labels'), '琴键标记', '<div class="group"></div>')
    const names = ['八度', '音名', '唱名', '隐藏']
    buttons(names, names[prefs.labels], (_, i) => {
      prefs.labels = i
      sync()
      close()
    })
  },
  location: () => chooseBar(false),
  loop: () => {
    if (loopA) {
      loopA = null
      sync()
      notice('已取消选区')
    } else chooseBar(true)
  },
  speed,
  settings,
  mix: () => {
    popup(
      $('#mix'),
      '分手音量',
      [1, 0]
        .map(
          (h) =>
            '<label class="line">' +
            (h ? '左手' : '右手') +
            '<input type="range" min="0" max="100" value="' +
            prefs.volume[h] +
            '"><output>' +
            prefs.volume[h] +
            '%</output></label>',
        )
        .join(''),
    )
    panel.querySelectorAll('input').forEach(
      (input, i) =>
        (input.oninput = () => {
          prefs.volume[1 - i] = +input.value
          input.nextElementSibling.textContent = input.value + '%'
          player.volume()
          save()
        }),
    )
  },
  library: () => {
    if (score) {
      player.stop()
      loopA = null
      sync()
    }
    library.open(score?.id)
  },
  fullscreen: async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else if (document.documentElement.requestFullscreen)
        await document.documentElement.requestFullscreen()
      else throw Error()
    } catch {
      notice('在 Safari 分享菜单选择「添加到主屏幕」后打开')
    }
  },
}
function preserveLine(update) {
  // Preserve the line being read, even when it is not the playing measure.
  const top = main.getBoundingClientRect().top
  const anchor = [...container.children].find(
    (r) => r.getBoundingClientRect().bottom > top,
  )
  const before = anchor?.getBoundingClientRect().top
  update()
  sync()
  if (anchor) main.scrollTop += anchor.getBoundingClientRect().top - before
  if (anchor === current().row && before >= top - 8)
    scrollToBar(current(), false)
}
function toggleAnnotation(key) {
  preserveLine(() => {
    prefs[key] = !prefs[key]
    if (key === 'fingering') showAnnotations(container, score, prefs)
  })
}
function toggleHand(h) {
  prefs.muted[h] = !prefs.muted[h]
  if (prefs.muted.every(Boolean)) prefs.muted[1 - h] = false
  previewNote = null
  sync()
}
for (const [id, fn] of Object.entries(actions)) $('#' + id).onclick = fn
$('h1').ondblclick = () => go(0)
$('#retry').onclick = start
window.addEventListener('hashchange', () => {
  const entry = urlEntry()
  if (entry && entry.id !== score?.id) switchSong(entry)
})
document.onfullscreenchange = () =>
  $('#fullscreen').replaceChildren(
    icon(document.fullscreenElement ? Minimize : Maximize),
  )
let wasPlaying
$('#progress').oninput = (e) => {
  if (wasPlaying == null) wasPlaying = player.playing
  go(score.beat((score.seconds * +e.target.value) / 10000), false)
}
$('#progress').onchange = () => {
  if (wasPlaying) player.play(false)
  wasPlaying = null
}
document.addEventListener('keydown', (e) => {
  if (library.visible || !score || pending) return
  if (e.key === 'Escape') {
    close()
    loopA = null
    sync()
    return
  }
  if (
    !panel.hidden ||
    e.target.matches('input,select') ||
    (e.code === 'Space' && e.target.matches('.chord')) ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey
  )
    return
  const action = {
    Space: 'play',
    ArrowLeft: 'prev',
    ArrowRight: 'next',
    Home: 'home',
  }[e.code]
  if (action) {
    e.preventDefault()
    if (action === 'home') go(0)
    else actions[action]()
  }
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden && score) {
    player.stop()
    sync()
  }
})
window.addEventListener('pagehide', save)
let timer, width
new ResizeObserver(() => {
  if (width === container.clientWidth) return
  width = container.clientWidth
  clearTimeout(timer)
  timer = setTimeout(() => {
    if (!score || pending) return
    close()
    layout()
  }, 90)
}).observe(container)
new ResizeObserver(fitScore).observe(main)
keyboard()
width = container.clientWidth
start()

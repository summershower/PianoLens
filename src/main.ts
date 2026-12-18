import { playhead } from './ui/playhead'
import { icon } from './ui/icons'
import { Maximize, Minimize } from 'lucide'
import { practiceControls } from './ui/controls'
import type { Entry, Score } from './core/model'
import type { Layout, DrawnBar, DrawnEvent } from './renderer/layout'
import {
  songKey,
  preferences,
  write,
  type Preferences,
} from './storage/preferences'
import { $ } from './ui/dom'
import { panels } from './ui/panels'
import { keyboard, keys } from './ui/keyboard'
import './style.css'
import {
  makeLibrary,
  recordSong,
  urlEntry,
  initialEntries,
  loadSong,
  credits,
} from './ui/library'
import { tappedPitch } from './core/reading'
import { rhythmView } from './ui/rhythm'
import { engrave, showAnnotations } from './renderer/engrave'
import { Player } from './audio/player'
let score: Score, prefs: Preferences, pending: AbortController | null
let drawing: Layout,
  resizing: AbortController | undefined,
  suspended = false
let flash: number
window.addEventListener('storage-unavailable', () =>
  notice('浏览器存储不可用，练习记录可能无法保存'),
)
const library = makeLibrary(switchSong)
const main = $('main'),
  panel = $('#panel'),
  container = $('#score')
const player = new Player(render, notice)
const dialogs = panels(
  panel,
  player,
  () => {
    previewNote = null
  },
  render,
  save,
)
const { popup, close, buttons, inspectChord } = dialogs
const current = () => drawing.bars[score.locate(player.pos).idx]
const drawRhythm = rhythmView($('#rhythm-panel'), (t) => {
  go(t)
  if (!player.playing) {
    const notes = score.notes.filter(
      (n) => Math.abs(n.t - t) < 1e-6 && !prefs.muted[n.h],
    )
    if (notes.length) player.preview(notes.map((n) => n.midi))
  }
})
let previewNote: DrawnEvent | null, loopA: number | null
function notice(text: string) {
  clearTimeout(flash)
  $('#notice').textContent = text
  $('#notice').hidden = false
  flash = setTimeout(() => ($('#notice').hidden = true), 2100)
}
function save() {
  if (score && !suspended)
    write(songKey(score.id), {
      ...prefs,
      pos: player.pos,
      measure: current().idx + 1,
    })
}
function setBusy(busy: boolean) {
  document.body.classList.toggle('busy', busy)
  for (const el of [main, $('footer'), $('.modes'), $('.right')])
    el.inert = busy || !score
  $<HTMLButtonElement>('#library').disabled = busy
  $('#loading').hidden = !busy
}
async function switchSong(entry: Entry) {
  pending?.abort()
  resizing?.abort()
  clearTimeout(timer)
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
    const view = await engrave(
      container,
      next,
      settings.zoom,
      select,
      settings,
      inspectChord,
      request.signal,
      next.locate(settings.pos).idx,
    )
    if (pending !== request) return
    view.commit()
    drawing = view.score
    score = next
    prefs = settings
    prefs.openedAt = Date.now()
    player.setScore(score, prefs)
    previewNote = loopA = wasPlaying = null
    main.scrollTop = 0
    $('#empty').hidden = true
    $('h1').textContent = score.title
    $('#byline').textContent = credits(score)
    $('#byline').hidden = !credits(score)
    document.title = score.title + ' · PianoLens'
    $('#location em').textContent = String(score.bars.length)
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

const display = playhead(
  player,
  current,
  drawRhythm,
  () => {
    previewNote = null
  },
  save,
)
const { scrollToBar } = display
function render() {
  display.render(score, prefs, previewNote)
}
function sync() {
  display.sync(score, drawing, prefs, loopA)
  render()
  save()
}
function layout() {
  $('#zoom').textContent = prefs.zoom + '%'
  $<HTMLButtonElement>('#minus').disabled = prefs.zoom <= 70
  $<HTMLButtonElement>('#plus').disabled = prefs.zoom >= 170
  resizing?.abort()
  clearTimeout(timer)
  const request = (resizing = new AbortController())
  save()
  timer = setTimeout(async () => {
    if (!score || pending) return
    try {
      const view = await engrave(
        container,
        score,
        prefs.zoom,
        select,
        prefs,
        inspectChord,
        request.signal,
        current().idx,
      )
      if (request.signal.aborted) return
      previewNote = null
      view.commit()
      drawing = view.score
      sync()
      scrollToBar(current(), false)
    } catch (error) {
      if (!request.signal.aborted) {
        console.error(error)
        notice('排版失败，请重试')
      }
    }
  }, 75)
}
function go(t: number, play = player.playing) {
  previewNote = null
  if (prefs.loop && (t < player.range[0] || t >= player.range[1]))
    prefs.loop = null
  player.jump(t, play)
  sync()
  scrollToBar(current())
}
function select(bar: DrawnBar, note?: DrawnEvent) {
  if (loopA === -1) {
    loopA = bar.idx + 1
    sync()
    notice('点选结束小节 B')
    return
  }
  if (loopA) {
    prefs.loop = [loopA, bar.idx + 1].sort((a, b) => a - b) as [number, number]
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
function step(direction: number) {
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
          .find((v) => v < player.pos - 0.001) ?? times.at(-1)!)
  go(t, false)
  const notes = score.notes.filter((n) => n.t === t && !prefs.muted[n.h])
  player.preview(notes.map((n) => n.midi))
  notice(notes.map((n) => keys[n.midi].ariaLabel).join('  ') || '当前声部休止')
}
function setMode(concert: boolean) {
  if (prefs.concert === concert) return
  prefs.concert = concert
  prefs.speed = concert ? 100 : 50
  prefs.metro = false
  if (player.playing) player.play(false)
  sync()
  notice(concert ? '演奏模式 · 原速与力度变化' : '练习模式 · 半速与稳定节拍')
}
const { speed, chooseBar, settings, readingMenu } = practiceControls({
  player,
  panel,
  dialogs,
  save,
  sync,
  current,
  notice,
  go,
  state: () => ({ prefs, score }),
  startPicking: () => {
    loopA = -1
  },
  suspend: () => {
    suspended = true
    player.stop()
  },
  updateReading: (update) =>
    preserveLine(() => {
      update()
      showAnnotations(container, drawing, prefs)
    }),
})
function toggleRhythm() {
  prefs.rhythm = !prefs.rhythm
  if (player.playing && prefs.metro && prefs.subdivide) player.play(false)
  sync()
  scrollToBar(current(), false)
}
$<HTMLSelectElement>('#division').onchange = (e) => {
  prefs.division = +(e.target as HTMLInputElement)
    .value as Preferences['division']
  if (player.playing && prefs.metro && prefs.subdivide) player.play(false)
  sync()
}
$<HTMLSelectElement>('#rhythm-click').onchange = (e) => {
  prefs.metro = (e.target as HTMLInputElement).value !== 'off'
  prefs.subdivide = (e.target as HTMLInputElement).value === 'grid'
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
    prefs.zoom = Math.max(70, prefs.zoom - 10)
    layout()
  },
  plus: () => {
    prefs.zoom = Math.min(170, prefs.zoom + 10)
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
      prefs.labels = i as Preferences['labels']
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
          input.nextElementSibling!.textContent = input.value + '%'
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
function preserveLine(update: () => void) {
  // Preserve the line being read, even when it is not the playing measure.
  const top = main.getBoundingClientRect().top
  const anchor = [...container.children].find(
    (r) => r.getBoundingClientRect().bottom > top,
  )
  const before = anchor?.getBoundingClientRect().top ?? top
  update()
  sync()
  if (anchor) main.scrollTop += anchor.getBoundingClientRect().top - before
  if (anchor === current().row && before >= top - 8)
    scrollToBar(current(), false)
}
function toggleAnnotation(key: 'chords' | 'fingering') {
  preserveLine(() => {
    prefs[key] = !prefs[key]
    if (key === 'fingering') showAnnotations(container, drawing, prefs)
  })
}
function toggleHand(h: number) {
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
let wasPlaying: boolean | null
$<HTMLInputElement>('#progress').oninput = (e) => {
  if (wasPlaying == null) wasPlaying = player.playing
  go(
    score.beat((score.seconds * +(e.target as HTMLInputElement).value) / 10000),
    false,
  )
}
$<HTMLInputElement>('#progress').onchange = () => {
  if (wasPlaying) player.play(false)
  wasPlaying = null
}
document.addEventListener('keydown', (e) => {
  if (!(e.target instanceof Element) || library.visible || !score || pending)
    return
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
  const action = (
    {
      Space: 'play',
      ArrowLeft: 'prev',
      ArrowRight: 'next',
      Home: 'home',
    } as const
  )[e.code as 'Space' | 'ArrowLeft' | 'ArrowRight' | 'Home']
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
let timer: number, width: number
new ResizeObserver(() => {
  if (width === container.clientWidth) return
  width = container.clientWidth
  if (!score || pending) return
  close()
  layout()
}).observe(container)
new ResizeObserver(() => {
  if (score) display.fitScore(drawing, prefs)
}).observe(main)
keyboard((keys) => {
  previewNote = null
  void player.preview(keys)
}, notice)
width = container.clientWidth
start()

import { offlinePanel } from './offline'
import { recordsPanel } from './records'
import { $ } from './dom'
import type { panels } from './panels'
import type { Score, Bar } from '../core/model'
import type { Preferences } from '../storage/preferences'
import type { Player } from '../audio/player'
interface Controls {
  player: Player
  panel: HTMLElement
  dialogs: ReturnType<typeof panels>
  save: () => void
  sync: () => void
  current: () => Bar
  notice: (msg: string) => void
  go: (t: number) => void
  state: () => { prefs: Preferences; score: Score }
  startPicking: () => void
  suspend: () => void
  updateReading: (update: () => void) => void
}
export function practiceControls({
  player,
  panel,
  dialogs,
  save,
  sync,
  current,
  notice,
  go,
  state,
  startPicking,
  suspend,
  updateReading,
}: Controls) {
  const { popup, close, buttons } = dialogs
  const clamp = (a: number, x: number, b: number) => Math.min(b, Math.max(a, x))
  function speed() {
    const { prefs, score } = state()
    popup(
      $('#speed'),
      '播放速度',
      '<label class="line">相对原速 <b id="percent"></b></label><input aria-label="速度百分比" type="range" min="10" max="150" id="rate"><div class="group"></div><label class="line">当前 BPM<input type="number" inputmode="numeric" id="bpm"></label><p>按百分比保留原谱中的变速，音高不变。</p>',
    )
    const refresh = () => {
      $<HTMLInputElement>('#rate').value = String(prefs.speed)
      $('#percent').textContent = prefs.speed + '%'
      $<HTMLInputElement>('#bpm').value = String(
        Math.round((score.bpmAt(player.pos) * prefs.speed) / 100),
      )
      panel
        .querySelectorAll('.group button')
        .forEach((b) =>
          b.classList.toggle(
            'primary',
            parseInt(b.textContent) === prefs.speed,
          ),
        )
    }
    const adjust = (v: number) => {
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
    $<HTMLInputElement>('#rate').oninput = (e) =>
      ($('#percent').textContent = (e.target as HTMLInputElement).value + '%')
    $<HTMLInputElement>('#rate').onchange = (e) =>
      adjust(+(e.target as HTMLInputElement).value)
    $<HTMLInputElement>('#bpm').onchange = (e) =>
      adjust(
        (+(e.target as HTMLInputElement).value * 100) / score.bpmAt(player.pos),
      )
  }
  function chooseBar(loop: boolean) {
    const { prefs, score } = state()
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
    $<HTMLSelectElement>('#start').value = String(
      prefs.loop?.[0] && loop ? prefs.loop[0] : current().idx + 1,
    )
    if (loop) {
      $<HTMLSelectElement>('#end').value = String(
        prefs.loop?.[1] || Math.min(score.bars.length, current().idx + 4),
      )
      $('#pick').onclick = () => {
        player.stop()
        prefs.loop = null
        startPicking()
        close()
        sync()
        notice('点选起始小节 A · 再按循环取消')
      }
      if (document.querySelector('#reset'))
        $('#reset').onclick = () => {
          prefs.loop = null
          close()
          sync()
          if (player.playing) player.play(false)
        }
    }
    $('#apply').onclick = () => {
      const a = +$<HTMLSelectElement>('#start').value
      if (loop)
        prefs.loop = [a, +$<HTMLSelectElement>('#end').value].sort(
          (x, y) => x - y,
        ) as [number, number]
      close()
      go(loop ? player.range[0] : score.bars[a - 1].start)
    }
  }
  function settings() {
    const { prefs } = state()
    save()
    popup(
      $('#settings'),
      '练习设置',
      '<label class="line">播放前预备一小节<input type="checkbox" id="countIn"></label><label class="line">跟随播放自动滚谱<input type="checkbox" id="follow"></label><p>点音符试听，点小节空白处定位。播放键两侧的箭头可逐音前进或后退，带竖线的按钮切换小节。</p><p>空格播放或暂停，方向键逐音试听。双击标题回到开头。</p><p>钢琴音源 · Salamander Grand Piano<br>Alexander Holm · CC BY 3.0</p>',
    )
    recordsPanel(panel, suspend, notice)
    offlinePanel(panel)
    panel.style.top =
      Math.max(
        8,
        Math.min(
          parseFloat(panel.style.top),
          innerHeight - panel.offsetHeight - 8,
        ),
      ) + 'px'
    for (const k of ['countIn', 'follow'] as const) {
      $<HTMLInputElement>('#' + k).checked = prefs[k]
      $<HTMLInputElement>('#' + k).onchange = (e) => {
        prefs[k] = (e.target as HTMLInputElement).checked
        save()
      }
    }
  }
  function readingMenu() {
    const { prefs } = state()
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
      for (const b of panel.querySelectorAll<HTMLButtonElement>(
        '#notation button',
      ))
        b.setAttribute('aria-pressed', String(b.value === prefs.reading))
      for (const b of panel.querySelectorAll<HTMLButtonElement>(
        '#scope button',
      )) {
        b.disabled = prefs.reading === 'off'
        b.setAttribute('aria-pressed', String(b.value === prefs.scope))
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
    for (const b of panel.querySelectorAll<HTMLButtonElement>(
      '#notation button, #scope button',
    )) {
      b.onclick = () => {
        updateReading(() => {
          if (b.parentElement!.id === 'notation')
            prefs.reading = b.value as Preferences['reading']
          else prefs.scope = b.value as Preferences['scope']
        })
        refresh()
      }
    }
    $('#reading-done').onclick = close
    refresh()
  }
  return { speed, chooseBar, settings, readingMenu }
}

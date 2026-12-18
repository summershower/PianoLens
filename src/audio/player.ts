import type { Score } from '../core/model'
import type { Preferences } from '../storage/preferences'
import { gridTicks } from '../core/rhythm'
import { timeline, noteCursor, lowerBound } from './scheduler'
import { Samples } from './samples'
const levels: Record<string, number> = {
  ppp: 0.32,
  pp: 0.43,
  p: 0.56,
  mp: 0.69,
  mf: 0.82,
  f: 0.95,
  ff: 1,
}
export class Player {
  pos = 0
  playing = false
  count = 0
  private ticket = 0
  private frame = 0
  private timer = 0
  private ctx!: AudioContext
  private master!: DynamicsCompressorNode
  private channels!: GainNode[]
  private prefs!: Preferences
  private score!: Score
  private index!: ReturnType<typeof timeline>
  private sources = new Set<AudioScheduledSourceNode>()
  private samples = new Samples()
  private render: () => void
  private notify: (message: string) => void
  constructor(render: () => void, notify: (message: string) => void) {
    this.render = render
    this.notify = notify
  }
  setScore(score: Score, prefs: Preferences) {
    this.stop()
    this.index = timeline(score)
    this.score = score
    this.prefs = prefs
    this.pos = prefs.pos
    this.volume()
  }
  async ready(keys: number[]) {
    if (!this.ctx) {
      this.ctx = new AudioContext()
      this.master = this.ctx.createDynamicsCompressor()
      this.master.threshold.value = -12
      this.master.connect(this.ctx.destination)
      this.channels = [0, 1].map(() => {
        const g = this.ctx.createGain()
        g.connect(this.master)
        return g
      })
      this.volume()
    }
    await Promise.all([this.ctx.resume(), this.samples.warm(this.ctx, keys)])
    if (keys.length && !this.samples.bytes)
      this.notify('采样尚未就绪，暂用合成音色')
  }
  volume() {
    this.channels?.forEach((channel, h) =>
      channel.gain.setTargetAtTime(
        this.prefs.muted[h] ? 0 : this.prefs.volume[h] / 100,
        this.ctx.currentTime,
        0.012,
      ),
    )
  }
  sound(
    midi: number,
    when: number,
    duration: number,
    gain: number,
    h: number | null,
    click = false,
  ) {
    const ctx = this.ctx,
      env = ctx.createGain()
    const sample = click ? undefined : this.samples.nearest(midi)
    const node = sample ? ctx.createBufferSource() : ctx.createOscillator()
    if (sample && node instanceof AudioBufferSourceNode) {
      node.buffer = sample.buffer
      node.playbackRate.value = 2 ** ((midi - sample.root) / 12)
    } else if (node instanceof OscillatorNode) {
      if (!click) this.samples.request([midi])
      node.frequency.value = 440 * 2 ** ((midi - 69) / 12)
      gain *= 0.15
    }
    const release = click ? 0.025 : this.prefs.concert ? 0.42 : 0.12
    const end = when + Math.max(0.028, duration)
    env.gain.setValueAtTime(0, when)
    env.gain.linearRampToValueAtTime(gain, when + 0.005)
    if (!sample) env.gain.setTargetAtTime(0, when + 0.006, click ? 0.013 : 0.45)
    if (sample) env.gain.setValueAtTime(gain, end)
    env.gain.setTargetAtTime(0, end, release / 4)
    node.connect(env)
    env.connect(h == null ? this.master : this.channels[h])
    this.sources.add(node)
    node.onended = () => {
      this.sources.delete(node)
      node.disconnect()
      env.disconnect()
    }
    node.start(when)
    node.stop(end + release * 1.6)
  }
  click(t: number, accent: boolean, sub = false) {
    this.sound(
      sub ? 76 : accent ? 89 : 82,
      t,
      0.04,
      sub ? 0.36 : 0.68,
      null,
      true,
    )
  }
  stop() {
    ++this.ticket
    this.playing = false
    this.count = 0
    clearInterval(this.timer)
    cancelAnimationFrame(this.frame)
    for (const node of this.sources) node.stop()
    this.sources.clear()
  }
  async preview(keys: number[], spacing = 0) {
    this.stop()
    this.render()
    const id = this.ticket
    try {
      await this.ready(keys)
    } catch {
      if (id === this.ticket) this.notify('音频启动失败，请重试')
      return
    }
    if (id !== this.ticket) return
    const start = this.ctx.currentTime
    keys.forEach((m, i) => this.sound(m, start + i * spacing, 0.75, 0.75, null))
  }
  get range() {
    const [a, b] = this.prefs.loop || [1, this.score.bars.length]
    return [
      this.score.bars[a - 1].start,
      this.score.bars[b]?.start ?? this.score.length,
    ]
  }
  jump(t: number, play = this.playing) {
    this.stop()
    this.pos = t
    this.render()
    if (play) this.play(false)
  }
  async play(countIn = true) {
    this.stop()
    const id = this.ticket,
      s = this.score,
      p = this.prefs
    const [a, b] = this.range
    if (this.pos < a || this.pos >= b - 0.0001) this.pos = a
    this.playing = true
    this.render()
    const first = s.time(this.pos),
      end = s.time(b)
    let cursor = noteCursor(this.index, first, end)
    try {
      await this.ready(cursor.upcoming(first + 0.5))
    } catch {
      if (id !== this.ticket) return
      this.notify('音频启动失败，请重试')
      this.stop()
      this.render()
      return
    }
    if (id !== this.ticket) return
    const speed = p.speed / 100,
      origin = this.pos,
      start = s.time(a)
    const beatTime = 60 / s.bpmAt(origin) / speed
    const lead = countIn && p.countIn ? s.locate(origin).pulses : 0
    const now = this.ctx.currentTime + 0.045,
      zero = now + lead * beatTime
    for (let n = 0; n < lead; n++) this.click(now + n * beatTime, !n)
    const cycle = end - start
    const clicks = p.metro
      ? s.bars
          .filter((bar) => bar.start >= a && bar.start < b)
          .flatMap((bar) =>
            gridTicks(bar, p.rhythm && p.subdivide ? p.division : 1).map(
              (tick) => ({
                t: s.time(tick.t),
                accent: tick.accent,
                sub: !tick.beat,
              }),
            ),
          )
      : []
    let scheduled = first,
      lastPass = 0,
      clickIndex = lowerBound(clicks, first, (c) => c.t)
    // Prime the next phrase after the first attack is ready.
    this.samples.request(cursor.upcoming(first + 2 * speed))
    // Schedule across the loop boundary on the audio clock, independently of screen refresh.
    const schedule = () => {
      const until = first + (this.ctx.currentTime + 0.32 - zero) * speed
      while (scheduled < until) {
        const pass = Math.max(0, Math.floor((scheduled - start + 1e-8) / cycle))
        if (pass && !p.loop) break
        const shift = pass * cycle,
          from = scheduled - shift,
          to = Math.min(end, until - shift)
        if (lastPass !== pass) {
          lastPass = pass
          cursor = noteCursor(this.index, start, end)
          clickIndex = 0
        }
        this.samples.request(cursor.upcoming(to + 2 * speed))
        const wall = (t: number) => zero + (t + shift - first) / speed
        cursor.range(to, (n, t) => {
          const bar = s.locate(n.t),
            local = n.t - bar.start
          const gain = p.concert
            ? (levels[n.dyn] || 0.7) *
              (n.h ? 0.83 : 1) *
              (local === 0 ? 1.12 : 0.97)
            : 0.74
          const delay = p.concert ? n.roll * 0.042 + (n.h ? 0 : 0.009) : 0
          const len = (Math.min(end, n.until) - t) / speed
          this.sound(
            n.midi,
            wall(t) + delay,
            Math.max(0.03, len * (p.concert ? 1 : 0.92) - delay),
            gain,
            n.h,
          )
        })
        while (clickIndex < clicks.length && clicks[clickIndex].t < to - 1e-8) {
          const { t, accent, sub } = clicks[clickIndex++]
          if (t >= from - 1e-8 && t < to - 1e-8)
            this.click(wall(t), accent, sub)
        }
        scheduled = to + shift
        if (until - scheduled < 1e-8) break
      }
    }
    const draw = () => {
      const elapsed = this.ctx.currentTime - zero
      this.count =
        elapsed < 0 ? Math.min(lead, Math.ceil(-elapsed / beatTime)) : 0
      let v = first + Math.max(0, elapsed) * speed
      if (v >= end && !p.loop) {
        this.stop()
        this.pos = 0
        this.render()
        return
      }
      if (v >= end) v = start + ((v - start) % cycle)
      this.pos = s.beat(v)
      this.render()
      this.frame = requestAnimationFrame(draw)
    }
    schedule()
    this.timer = setInterval(schedule, 35)
    draw()
  }
}

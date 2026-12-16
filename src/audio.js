import { gridTicks } from './rhythm.js'
const roots = Array.from({ length: 30 }, (_, i) => 21 + 3 * i)
const file = (m) =>
  ['C', '', '', 'Ds', '', '', 'Fs', '', '', 'A'][m % 12] +
  (Math.floor(m / 12) - 1)
const levels = {
  ppp: 0.32,
  pp: 0.43,
  p: 0.56,
  mp: 0.69,
  mf: 0.82,
  f: 0.95,
  ff: 1,
}
export class Player {
  constructor(render, notify) {
    Object.assign(this, {
      render,
      notify,
      pos: 0,
      playing: false,
      buffers: new Map(),
      sources: new Set(),
      ticket: 0,
    })
  }
  loadSamples() {
    return Promise.all(
      roots.map(async (m) => {
        try {
          const url = './piano/' + file(m) + '.mp3'
          const res = await fetch(url)
          if (res.ok) return [m, await res.arrayBuffer()]
        } catch {}
      }),
    )
  }
  setScore(score, prefs) {
    this.stop()
    this.raw ??= this.loadSamples()
    this.score = score
    this.prefs = prefs
    this.pos = prefs.pos
    this.volume()
  }
  async ready() {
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
      this.decoding = this.raw
        .then((all) =>
          Promise.all(
            all.filter(Boolean).map(async ([m, data]) => {
              try {
                this.buffers.set(m, await this.ctx.decodeAudioData(data))
              } catch {}
            }),
          ),
        )
        .then(() => {
          if (!this.buffers.size) this.notify('采样不可用，暂用合成音色')
        })
    }
    await this.ctx.resume()
    await this.decoding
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
  sound(midi, when, duration, gain, h, click = false) {
    const ctx = this.ctx,
      env = ctx.createGain(),
      sample = !click && this.buffers.size
    const node = sample ? ctx.createBufferSource() : ctx.createOscillator()
    if (sample) {
      const root = [...this.buffers.keys()].sort(
        (a, b) => Math.abs(a - midi) - Math.abs(b - midi),
      )[0]
      node.buffer = this.buffers.get(root)
      node.playbackRate.value = 2 ** ((midi - root) / 12)
    } else {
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
  click(t, accent, sub = false) {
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
  async preview(keys, spacing = 0) {
    this.stop()
    this.render()
    const id = this.ticket
    await this.ready()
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
  jump(t, play = this.playing) {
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
    try {
      await this.ready()
    } catch {
      this.notify('音频启动失败，请重试')
      this.stop()
      this.render()
      return
    }
    if (id !== this.ticket) return
    const speed = p.speed / 100,
      origin = this.pos,
      first = s.time(origin),
      start = s.time(a),
      end = s.time(b)
    const beatTime = 60 / s.bpmAt(origin) / speed
    const lead = countIn && p.countIn ? s.locate(origin).pulses : 0
    const now = this.ctx.currentTime + 0.045,
      zero = now + lead * beatTime
    for (let n = 0; n < lead; n++) this.click(now + n * beatTime, !n)
    const cycle = end - start
    const notes = s.notes
      .filter((n) => n.t < b && n.end > a)
      .map((n) => ({ ...n, at: s.time(n.t), until: s.time(n.end) }))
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
    let scheduled = first
    // Schedule across the loop boundary on the audio clock, independently of screen refresh.
    const schedule = () => {
      const until = first + (this.ctx.currentTime + 0.16 - zero) * speed
      while (scheduled < until) {
        const pass = Math.max(0, Math.floor((scheduled - start + 1e-8) / cycle))
        if (pass && !p.loop) break
        const shift = pass * cycle,
          from = scheduled - shift,
          to = Math.min(end, until - shift)
        const restart = pass ? start : first
        const wall = (t) => zero + (t + shift - first) / speed
        for (const n of notes) {
          const t = Math.max(restart, n.at)
          if (t < from - 1e-8 || t >= to - 1e-8 || n.until <= restart + 1e-8)
            continue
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
        }
        for (const { t, accent, sub } of clicks) {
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

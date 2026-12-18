// Keep original stereo tails for sustained notes. Limit resident decoded PCM,
// not compressed HTTP bytes. Active sources may retain evicted buffers briefly.
export const budget = 64 * 1024 * 1024
const rootOf = (m: number) => 21 + 3 * Math.round((m - 21) / 3)
const path = (m: number) =>
  './piano/' +
  ['C', '', '', 'Ds', '', '', 'Fs', '', '', 'A'][m % 12] +
  (Math.floor(m / 12) - 1) +
  '.mp3'
export class Samples {
  private buffers = new Map<number, AudioBuffer>()
  private pending = new Set<number>()
  private retry = new Map<number, number>()
  private queue: number[] = []
  private used = 0
  private context?: AudioContext
  private waiters = new Set<() => void>()
  get bytes() {
    return this.used
  }
  private touch(m: number) {
    const buffer = this.buffers.get(m)
    if (buffer) {
      this.buffers.delete(m)
      this.buffers.set(m, buffer)
    }
    return buffer
  }
  nearest(midi: number) {
    let root = rootOf(midi)
    if (!this.buffers.has(root)) {
      let distance = 5
      for (const m of this.buffers.keys())
        if (Math.abs(midi - m) < distance) {
          distance = Math.abs(midi - m)
          root = m
        }
    }
    const buffer = this.touch(root)
    if (buffer) return { buffer, root }
  }
  request(keys: number[], priority = false) {
    if (!keys.length && !priority) return
    const wanted = [...new Set(keys.map(rootOf))].filter(
      (m) =>
        !this.touch(m) &&
        !this.pending.has(m) &&
        (this.retry.get(m) ?? 0) <= Date.now(),
    )
    if (priority) this.queue = wanted
    else for (const m of wanted) if (!this.queue.includes(m)) this.queue.push(m)
    this.pump()
  }
  async warm(ctx: AudioContext, keys: number[]) {
    this.context = ctx
    this.request(keys, true)
    if (!keys.length) return
    // Bound initial latency even if one request never responds.
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer)
        this.waiters.delete(check)
        resolve()
      }
      const check = () => {
        if (
          keys.every((m) => this.buffers.has(rootOf(m))) ||
          (!this.pending.size && !this.queue.length)
        )
          done()
      }
      const timer = setTimeout(done, 350)
      this.waiters.add(check)
      check()
    })
  }
  private pump() {
    while (this.context && this.pending.size < 3 && this.queue.length) {
      const m = this.queue.shift()!
      if (this.pending.has(m) || this.touch(m)) continue
      this.pending.add(m)
      void this.load(this.context, m)
    }
  }
  private async load(ctx: AudioContext, m: number) {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 4500)
    try {
      const res = await fetch(path(m), { signal: controller.signal })
      if (!res.ok) throw Error()
      const buf = await ctx.decodeAudioData(await res.arrayBuffer())
      const size = (b: AudioBuffer) => b.numberOfChannels * b.length * 4
      if (size(buf) > budget) throw Error()
      while (this.used + size(buf) > budget) {
        const [key, old] = this.buffers.entries().next().value!
        this.buffers.delete(key)
        this.used -= size(old)
      }
      this.buffers.set(m, buf)
      this.used += size(buf)
      this.retry.delete(m)
    } catch {
      this.retry.set(m, Date.now() + 15000)
    } finally {
      clearTimeout(timeout)
      this.pending.delete(m)
      this.pump()
      this.waiters.forEach((check) => check())
    }
  }
}

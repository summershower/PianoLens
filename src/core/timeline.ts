// Rightmost segment at or before a beat/second, clamped to the first segment.
export function segmentAt<T>(items: T[], key: (item: T) => number) {
  if (!items.length) throw Error('时间线为空')
  return (t: number) => {
    let lo = 0,
      hi = items.length
    while (lo + 1 < hi) {
      const mid = (lo + hi) >>> 1
      if (key(items[mid]) <= t) lo = mid
      else hi = mid
    }
    return items[lo]
  }
}

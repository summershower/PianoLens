import {
  createElement,
  Search,
  X,
  Heart,
  ChevronDown,
  AudioLines,
  BookOpen,
  FileMusic,
  Headphones,
  ListFilter,
} from 'lucide'
import catalog from 'virtual:pianolens-catalog'
import { readScore } from './music'
import { reviewLabels } from './reviews.js'

const reviewIcons = {
  original: AudioLines,
  segments: AudioLines,
  preview: Headphones,
  performance: Headphones,
  published: BookOpen,
  sample: BookOpen,
  score: FileMusic,
}
const reviewText = ({ type, detail }) =>
  [reviewLabels[type], detail].filter(Boolean).join(' · ')

export const read = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key))
  } catch {
    return null
  }
}
export const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {}
}
export const songKey = (id) => 'lens.v1.' + id
export function preferences(score) {
  const p = {
    pos: 0,
    speed: 50,
    concert: false,
    volume: [90, 85],
    muted: [false, false],
    loop: null,
    metro: false,
    countIn: false,
    zoom: 100,
    keyboard: true,
    fingering: true,
    chords: true,
    reading: 'off',
    scope: 'all',
    rhythm: false,
    division: 0,
    subdivide: false,
    labels: 0,
    follow: true,
    ...read(songKey(score.id)),
  }
  if (!['off', 'name', 'fixed', 'number'].includes(p.reading)) p.reading = 'off'
  if (!['all', 'ledger', 'altered', 'tap'].includes(p.scope)) p.scope = 'all'
  if (![0, 2, 3, 4, 5, 6, 8].includes(p.division)) p.division = 0
  if (!Number.isFinite(p.pos) || p.pos < 0 || p.pos >= score.length) p.pos = 0
  if (!Number.isFinite(p.speed) || p.speed < 10 || p.speed > 150) p.speed = 50
  if (!Number.isFinite(p.zoom) || p.zoom < 70 || p.zoom > 170) p.zoom = 100
  if (
    p.loop &&
    (!Array.isArray(p.loop) ||
      p.loop.length !== 2 ||
      !p.loop.every(Number.isInteger) ||
      p.loop[0] < 1 ||
      p.loop[1] < p.loop[0] ||
      p.loop[1] > score.bars.length)
  )
    p.loop = null
  return p
}
export async function loadSong(entry, signal) {
  const response = await fetch(entry.url, { signal })
  if (!response.ok) throw Error('下载失败 (' + response.status + ')')
  return readScore(await response.text(), entry.id)
}
export const urlEntry = () => {
  const slug = new URLSearchParams(location.hash.slice(1)).get('score')
  return catalog.find((s) => s.id === slug + '.musicxml')
}
export function recordSong(id) {
  write('lens.song', id)
  const fragment = new URLSearchParams({ score: id.replace(/\.musicxml$/, '') })
  try {
    history.replaceState(null, '', '#' + fragment)
  } catch {}
}
export function initialEntries() {
  const last = urlEntry() || catalog.find((s) => s.id === read('lens.song'))
  return last ? [last, ...catalog.filter((s) => s !== last)] : catalog
}
export function credits(s) {
  return [s.composer, s.edition, s.arranger && s.arranger + ' 编曲']
    .filter(Boolean)
    .join(' · ')
}
// Match French titles with or without accents and typographic apostrophes.
const searchText = (s) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f’']/g, '')
    .replace(/[:：]/g, ' ')

const el = (tag, cls, label) => {
  const node = document.createElement(tag)
  node.className = cls
  if (label != null) node.textContent = label
  return node
}
export function makeLibrary(onSelect) {
  const dialog = document.createElement('dialog')
  dialog.id = 'collection'
  dialog.setAttribute('aria-labelledby', 'collection-title')
  dialog.innerHTML = `
 <div class="catalog-top">
   <h2 id="collection-title">曲谱库</h2>
   <span class="total"></span>
   <button aria-label="关闭曲谱库" autofocus></button>
 </div>
 <label class="find-song"><input type="search" placeholder="搜索曲名、作曲家或版本" aria-label="搜索乐谱"></label>
 <div class="filters" role="group" aria-label="筛选曲谱">
   <button data-view="all">全部</button>
   <button data-view="recent">最近练习</button>
   <button data-view="saved">收藏</button>
   <label class="review-filter">
     <select aria-label="按校准状态筛选"><option value="">校准状态</option></select>
   </label>
 </div>
 <div id="songs" aria-live="polite"></div>`
  document.body.append(dialog)
  const get = (s) => dialog.querySelector(s),
    close = get('.catalog-top button'),
    search = get('input'),
    filter = get('.review-filter select'),
    list = get('#songs')
  get('.review-filter').prepend(
    createElement(ListFilter, { 'aria-hidden': 'true' }),
  )
  const types = new Set(catalog.flatMap((s) => s.reviews.map((r) => r.type)))
  for (const [type, label] of Object.entries(reviewLabels)) {
    if (types.has(type)) filter.add(new Option(label, type))
  }
  get('.find-song').prepend(createElement(Search))
  close.append(createElement(X))
  close.onclick = () => dialog.close()
  dialog.onclick = (e) => {
    if (e.target !== dialog) return
    const box = dialog.getBoundingClientRect()
    if (
      e.clientX < box.left ||
      e.clientX > box.right ||
      e.clientY < box.top ||
      e.clientY > box.bottom
    )
      dialog.close()
  }
  const favorites = read('lens.favorites')
  const order = new Intl.Collator('zh-CN', {
    numeric: true,
    sensitivity: 'base',
  })
  // Keep edition names visible when two scores share a title.
  const titles = new Set()
  const repeatedTitles = new Set()
  for (const { title } of catalog) {
    if (titles.has(title)) repeatedTitles.add(title)
    titles.add(title)
  }
  const saved = new Set(Array.isArray(favorites) ? favorites : [])
  let view = 'all',
    active,
    records
  function refresh() {
    for (const b of dialog.querySelectorAll('[data-view]'))
      b.setAttribute('aria-pressed', b.dataset.view === view)
    const query = searchText(search.value).trim().split(/\s+/)
    const results = records.filter(({ song: s, p }) => {
      if (view === 'recent' && !p.openedAt) return false
      if (view === 'saved' && !saved.has(s.id)) return false
      if (filter.value && !s.reviews.some((r) => r.type === filter.value))
        return false
      const text = searchText(
        [s.title, credits(s), s.id, ...s.reviews.map(reviewText)].join(' '),
      )
      return query.every((word) => text.includes(word))
    })
    if (view === 'recent') results.sort((a, b) => b.p.openedAt - a.p.openedAt)
    else results.sort((a, b) => order.compare(a.song.title, b.song.title))
    get('.total').textContent = results.length + ' 首'
    filter.parentElement.classList.toggle('filtered', !!filter.value)
    list.replaceChildren()
    if (!results.length) {
      list.append(
        el(
          'p',
          'empty-songs',
          search.value.trim() || filter.value
            ? '没有找到匹配的曲谱'
            : view === 'saved'
              ? '点曲目右侧的爱心即可收藏'
              : view === 'recent'
                ? '还没有练习记录'
                : '曲谱库暂时为空',
        ),
      )
      return
    }
    for (const [index, { song: s, p }] of results.entries()) {
      const row = el('div', 'song-row'),
        current = s.id === active
      const b = el('button', 'song')
      b.dataset.id = s.id
      b.setAttribute('aria-current', current ? 'true' : 'false')
      const art = el('span', 'cover')
      art.setAttribute('aria-hidden', 'true')
      if (current) art.append(createElement(AudioLines))
      else art.textContent = String(index + 1).padStart(2, '0')
      const text = el('span', 'song-text')
      const title = el('span', 'song-title')
      title.append(el('strong', '', s.title))
      const key = s.tonality
      const seconds = Math.round(s.seconds)
      const duration =
        Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
      const details = [
        key,
        s.meter + ' 拍',
        s.pulseSymbol + ' = ' + s.bpm,
        duration,
      ]
        .filter(Boolean)
        .join(' · ')
      text.append(title)
      const author = s.composer || (s.arranger && s.arranger + ' 编曲')
      const subtitle = [author, repeatedTitles.has(s.title) && s.edition]
        .filter(Boolean)
        .join(' · ')
      if (subtitle) text.append(el('span', 'song-meta', subtitle))
      const reviews = el('span', 'song-reviews')
      for (const review of s.reviews) {
        const badge = el('span', 'review-badge', reviewText(review))
        badge.dataset.review = review.type
        const icon = reviewIcons[review.type]
        if (icon) badge.prepend(createElement(icon, { 'aria-hidden': 'true' }))
        reviews.append(badge)
      }
      text.append(reviews)
      const pos = el('span', 'practice-info')
      const bar = p.measure >= 1 && p.measure <= s.measures ? p.measure : null
      pos.append(
        el(
          'span',
          '',
          bar
            ? '第 ' + bar + ' / ' + s.measures + ' 小节'
            : s.measures + ' 小节',
        ),
      )
      if (bar) {
        const track = el('span', 'practice-track'),
          fill = el('i', '')
        fill.style.width = (bar / s.measures) * 100 + '%'
        track.append(fill)
        pos.append(track)
      }
      b.append(art, text)
      const info = el('button', 'song-info')
      const extra = el('div', 'song-details')
      extra.id = 'song-details-' + index
      extra.hidden = true
      const edition = [
        !repeatedTitles.has(s.title) && s.edition,
        s.composer && s.arranger && s.arranger + ' 编曲',
      ]
        .filter(Boolean)
        .join(' · ')
      if (edition) extra.append(el('div', '', edition))
      extra.append(el('div', '', details))
      info.setAttribute(
        'aria-label',
        '《' + s.title + '》曲谱详情，' + pos.textContent,
      )
      info.setAttribute('aria-controls', extra.id)
      info.setAttribute('aria-expanded', 'false')
      info.append(pos, createElement(ChevronDown, { 'aria-hidden': 'true' }))
      info.onclick = () => {
        extra.hidden = !extra.hidden
        info.setAttribute('aria-expanded', String(!extra.hidden))
        if (!extra.hidden) extra.scrollIntoView({ block: 'nearest' })
      }
      b.onclick = () => {
        dialog.close()
        if (!current) onSelect(s)
      }
      const heart = el('button', 'favorite')
      heart.append(createElement(Heart))
      function paint() {
        heart.setAttribute('aria-pressed', saved.has(s.id))
        heart.setAttribute(
          'aria-label',
          (saved.has(s.id) ? '取消收藏' : '收藏') + '《' + s.title + '》',
        )
      }
      paint()
      heart.onclick = () => {
        if (saved.has(s.id)) saved.delete(s.id)
        else saved.add(s.id)
        write('lens.favorites', [...saved])
        if (view === 'saved') refresh()
        else paint()
      }
      row.append(b, info, heart, extra)
      list.append(row)
    }
  }
  for (const b of dialog.querySelectorAll('[data-view]'))
    b.onclick = () => {
      view = b.dataset.view
      refresh()
      list.scrollTop = 0
    }
  search.oninput = filter.onchange = () => {
    refresh()
    list.scrollTop = 0
  }
  return {
    get visible() {
      return dialog.open
    },
    open(id) {
      active = id
      records = catalog.map((s) => ({ song: s, p: read(songKey(s.id)) || {} }))
      view = 'all'
      filter.value = ''
      search.value = ''
      refresh()
      dialog.showModal()
      list.scrollTop = 0
      const selected = list.querySelector('[aria-current=true]')
      if (selected) selected.scrollIntoView({ block: 'start' })
    },
  }
}

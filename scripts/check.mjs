import { catalog } from './catalog.mjs'
import { reviewLabels } from '../src/core/reviews.ts'
const songs = catalog('scores')
if (!songs.length) throw new Error('scores/ 目录中没有可发布的 .musicxml 文件')
console.table(
  songs.map(({ id, title, measures, meter, bpm, reviews }) => ({
    id,
    title,
    measures,
    meter,
    bpm,
    reviews: reviews.map((r) => reviewLabels[r.type]).join(' / '),
  })),
)

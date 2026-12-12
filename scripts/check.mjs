import { catalog } from './catalog.mjs'
const songs = catalog('scores')
if (!songs.length) throw new Error('scores/ 目录中没有可发布的 .musicxml 文件')
console.table(
  songs.map(({ id, title, measures, meter, bpm }) => ({
    id,
    title,
    measures,
    meter,
    bpm,
  })),
)

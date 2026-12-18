import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

// Build from the emitted bundle so hashed filenames and Pages subpaths work.
export function offline() {
  return {
    name: 'pianolens-offline',
    apply: 'build',
    writeBundle(options, bundle) {
      const dir = options.dir
      const publicFiles = [
        'manifest.webmanifest',
        'icon-192.png',
        'icon-512.png',
        'lens.svg',
        'credits.txt',
        ...readdirSync('public/piano')
          .filter((n) => n.endsWith('.mp3'))
          .map((n) => 'piano/' + n),
      ]
      const files = [
        ...new Set([...Object.keys(bundle), ...publicFiles]),
      ].sort()
      const hash = createHash('sha256')
      const worker = readFileSync('scripts/sw.js', 'utf8')
      hash.update(worker)
      for (const f of files)
        hash.update(f).update(readFileSync(resolve(dir, f)))
      const version = hash.digest('hex').slice(0, 16)
      writeFileSync(
        resolve(dir, 'sw.js'),
        `self.release=${JSON.stringify({ files, version })}\n` + worker,
      )
    },
  }
}

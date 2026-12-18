import { offline } from './scripts/offline.mjs'
import { defineConfig } from 'vite'
import { resolve } from 'node:path'
import { catalog } from './scripts/catalog.mjs'

const name = 'virtual:pianolens-catalog'
export default defineConfig({
  plugins: [
    offline(),
    {
      name: 'pianolens-catalog',
      resolveId(id) {
        if (id === name) return '\0' + name
      },
      load(id) {
        if (id !== '\0' + name) return
        const dir = resolve('scores')
        const entries = catalog(dir)
        // Use Vite asset URLs so changes invalidate caches on GitHub Pages.
        const imports = entries.map(({ id }, i) => {
          this.addWatchFile(resolve(dir, id))
          return (
            'import url' +
            i +
            ' from ' +
            JSON.stringify('/scores/' + id + '?url&no-inline')
          )
        })
        const urls = entries.map((_, i) => 'url' + i)
        return (
          imports.join('\n') +
          '\nconst urls=[' +
          urls +
          '];\nexport default ' +
          JSON.stringify(entries) +
          '.map((entry,i)=>({...entry,url:urls[i]}))'
        )
      },
      configureServer(server) {
        const dir = resolve('scores')
        server.watcher.on('all', (event, path) => {
          if (path.startsWith(dir + '/') && path.endsWith('.musicxml')) {
            const mod = server.moduleGraph.getModuleById('\0' + name)
            if (mod) server.moduleGraph.invalidateModule(mod)
            server.ws.send({ type: 'full-reload' })
          }
        })
      },
    },
  ],
})

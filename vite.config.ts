import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Cycling GPX tracks live in the project-root `tracks/` folder. This plugin
// makes them available to the app at /tracks/<file>.gpx and exposes an
// auto-generated /tracks/index.json manifest, both in dev and in the
// production build — so dropping a new .gpx in the folder is all it takes.
const TRACKS_DIR = fileURLToPath(new URL('./tracks', import.meta.url))

function trackFiles(): string[] {
  if (!existsSync(TRACKS_DIR)) return []
  return readdirSync(TRACKS_DIR)
    .filter((f) => f.toLowerCase().endsWith('.gpx'))
    .sort()
}

function tracksManifest(): string {
  return JSON.stringify({ tracks: trackFiles() }, null, 2)
}

function tracksPlugin(): Plugin {
  return {
    name: 'serve-tracks',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? '').split('?')[0]
        if (!url.startsWith('/tracks/')) return next()

        if (url === '/tracks/index.json') {
          res.setHeader('Content-Type', 'application/json')
          res.end(tracksManifest())
          return
        }

        const name = decodeURIComponent(url.slice('/tracks/'.length))
        const file = join(TRACKS_DIR, name)
        // Guard against path traversal outside the tracks folder.
        if (name && !name.includes('..') && existsSync(file)) {
          res.setHeader('Content-Type', 'application/gpx+xml')
          res.end(readFileSync(file))
        } else {
          res.statusCode = 404
          res.end('Not found')
        }
      })
    },
    closeBundle() {
      const outDir = join(TRACKS_DIR, '..', 'dist', 'tracks')
      mkdirSync(outDir, { recursive: true })
      for (const f of trackFiles()) copyFileSync(join(TRACKS_DIR, f), join(outDir, f))
      writeFileSync(join(outDir, 'index.json'), tracksManifest())
    },
  }
}

export default defineConfig({
  // Relative base so the production build works when hosted in a subpath,
  // e.g. https://<user>.github.io/ktm-resources/ on GitHub Pages.
  base: './',
  plugins: [react(), tracksPlugin()],
  server: {
    port: 5000,
    host: true,
  },
})

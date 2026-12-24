import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { NEW } from './src/arcade/list.js'
import { wall } from './src/arcade/wall.js'

// Every game has a page of its own, so that a link sent to a friend shows its name and picture.
const page = (html, g) => html.replaceAll('%ID%', g.id).replaceAll('%TITLE%', g.title).replaceAll('%LINE%', g.line)
let dir = 'dist'
const pages = {
  name: 'game-pages',
  transformIndexHtml: { order: 'pre', handler: (html, ctx) => { if (html.includes('%WALL%')) return html.replace('%WALL%', wall()); const g = NEW.find((x) => ctx.originalUrl?.split('?')[0].replace(/\/$/, '') === `/games/${x.id}`); return g ? page(html, g) : html } },
  configResolved(c) { dir = c.build.outDir },
  closeBundle() {
    let html
    try { html = readFileSync(`${dir}/play.html`, 'utf8') } catch { return }
    mkdirSync(`${dir}/games`, { recursive: true })
    for (const g of NEW) writeFileSync(`${dir}/games/${g.id}.html`, page(html, g))
    rmSync(`${dir}/play.html`)
  },
}

// Mirrors the rewrites in vercel.json for `vite dev` and `vite preview`:
// kali URLs get the IT system (app.html), /game gets the game, other pages the site (public/home.html).
const routes = (built) => (server) => {
  server.middlewares.use((req, _res, next) => {
    const path = req.url.split('?')[0]
    const more = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : ''
    if (/^\/game\/?$/.test(path)) req.url = '/game.html'
    else if (/^\/games\/?$/.test(path)) req.url = '/games.html'
    else if (/^\/games\/[a-z]+\/?$/.test(path)) req.url = (built ? `/games/${path.split('/')[2]}.html` : '/play.html') + more
    else if (path === '/' || !/[.@]/.test(path)) req.url = /kali/i.test(path) ? '/app.html' : '/home.html'
    next()
  })
}

export default defineConfig({
  plugins: [
    { name: 'site-routes', configureServer: routes(false), configurePreviewServer: routes(true) },
    pages,
    react(),
    tailwindcss(),
  ],
  build: { rollupOptions: { input: ['app.html', 'game.html', 'games.html', 'play.html'] } },
})

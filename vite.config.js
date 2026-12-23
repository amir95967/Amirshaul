import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Mirrors the rewrites in vercel.json for `vite dev` and `vite preview`:
// kali URLs get the IT system (app.html), page URLs get the site (public/home.html).
const routes = (server) => {
  server.middlewares.use((req, _res, next) => {
    const path = req.url.split('?')[0]
    if (path === '/' || !/[.@]/.test(path)) req.url = /kali/i.test(path) ? '/app.html' : '/home.html'
    next()
  })
}

export default defineConfig({
  plugins: [
    { name: 'site-routes', configureServer: routes, configurePreviewServer: routes },
    react(),
    tailwindcss(),
  ],
  build: { rollupOptions: { input: 'app.html' } },
})

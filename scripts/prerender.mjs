// Renders the public page into dist/index.html after `vite build`, so a first-time visitor sees it
// before any JavaScript has loaded. React then renders the same page over it.
// Usage: node scripts/prerender.mjs [--mode emulator]
import { createHash } from 'node:crypto'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { build } from 'vite'

const modeArg = process.argv.indexOf('--mode')
const mode = modeArg > 0 ? process.argv[modeArg + 1] : 'production'
const outDir = 'node_modules/.prerender'

await build({ mode, logLevel: 'warn', build: { ssr: 'src/prerender.tsx', outDir, emptyOutDir: true, copyPublicDir: false } })
const { renderLanding, structuredData, SITE_URL } = await import(pathToFileURL(`${outDir}/prerender.js`).href)

const file = 'dist/index.html'
let html = readFileSync(file, 'utf8')
const empty = '<div id="root"></div>'
if (!html.includes(empty)) throw new Error('dist/index.html has no empty #root to fill')
html = html
  // index.html names the default address; a custom domain (VITE_SITE_URL) replaces it everywhere.
  .replaceAll('https://clinicdesk-m2pnexus.web.app', SITE_URL)
  .replace(empty, `<div id="root"><div data-prerender>${renderLanding()}</div></div>`)
  .replace('</head>', `    <script type="application/ld+json">${structuredData()}</script>\n  </head>`)
writeFileSync(file, html)

// The service worker keeps index.html for offline use; give it the new file's revision.
const sw = 'dist/sw.js'
const revision = createHash('md5').update(html).digest('hex')
const swText = readFileSync(sw, 'utf8')
const next = swText.replace(/(\{url:"index\.html",revision:")[0-9a-f]+(")/, `$1${revision}$2`)
if (next === swText) throw new Error('index.html not found in the service worker precache list')
writeFileSync(sw, next)

// One public page: a sitemap and a robots.txt that point to it, at the configured address.
writeFileSync(
  'dist/sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${SITE_URL}/</loc></url>\n</urlset>\n`,
)
writeFileSync('dist/robots.txt', readFileSync('dist/robots.txt', 'utf8').replaceAll('https://clinicdesk-m2pnexus.web.app', SITE_URL))

rmSync(outDir, { recursive: true, force: true })
console.log(`prerendered the public page into ${file} (${Math.round(html.length / 1024)} kB)`)

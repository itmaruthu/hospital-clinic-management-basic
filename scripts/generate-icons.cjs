// Renders public/favicon.svg into the PNG icons the PWA manifest needs.
// Run: node scripts/generate-icons.cjs  (needs Playwright with Chromium installed)
const { chromium } = require('playwright')
const { readFileSync } = require('node:fs')
const path = require('node:path')

const svg = readFileSync(path.join(__dirname, '../public/favicon.svg'), 'utf8')
const out = (name) => path.join(__dirname, '../public/icons', name)

;(async () => {

const browser = await chromium.launch()
const page = await browser.newPage()

async function render(name, size, { maskable = false } = {}) {
  await page.setViewportSize({ width: size, height: size })
  // Maskable icons need the logo inside a central safe zone on a full-bleed background.
  const inner = maskable ? Math.round(size * 0.7) : size
  const html = `<body style="margin:0;display:grid;place-items:center;width:${size}px;height:${size}px;background:${maskable ? '#155c49' : 'transparent'}">
    <div style="width:${inner}px;height:${inner}px">${svg.replace('<svg', '<svg width="100%" height="100%"')}</div></body>`
  await page.setContent(html)
  await page.screenshot({ path: out(name), omitBackground: !maskable })
}

await render('icon-192.png', 192)
await render('icon-512.png', 512)
await render('icon-maskable-512.png', 512, { maskable: true })
await render('apple-touch-icon.png', 180, { maskable: true })
await browser.close()
console.log('icons written to public/icons/')
})()

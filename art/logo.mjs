// ロゴを透明な背景のPNGにする。node art/logo.mjs <出力先のPNG>
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'

const { chromium } = createRequire(import.meta.url)('playwright')
const svg = await readFile(new URL('../public/logo-funky-smash.svg', import.meta.url), 'utf8')
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1300, height: 397 } })
await page.setContent(`<style>body { margin: 0 } svg { width: 1300px; height: auto }</style>${svg}`)
await page.screenshot({ path: process.argv[2], omitBackground: true })
await browser.close()

// icon.svg から、ホーム画面用のアイコンを public/ に書き出す。
//   node art/icon.mjs [ストア用の1024pxの出力先.png]
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const { chromium } = createRequire(import.meta.url)('playwright')
const path = file => fileURLToPath(new URL(file, import.meta.url))
const svg = await readFile(path('icon.svg'), 'utf8')
const [store] = process.argv.slice(2)
const browser = await chromium.launch()
try {
  for (const [size, out] of [[180, path('../public/apple-touch-icon.png')], [192, path('../public/icon-192.png')], ...store ? [[1024, store]] : []]) {
    const page = await browser.newPage({ viewport: { width: size, height: size } })
    await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${svg}`)
    await page.screenshot({ path: out })
    await page.close()
  }
} finally {
  await browser.close()
}

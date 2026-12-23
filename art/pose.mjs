// poses.json の構図をゲームの骨格に取らせ、keyart.py が読む poses/*.json に書き出す。
//   node art/pose.mjs [title versus racket]
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import http from 'node:http'
import { createRequire } from 'node:module'
import { extname } from 'node:path'

const { chromium } = createRequire(import.meta.url)('playwright')
const root = new URL('..', import.meta.url)
const types = { '.html': 'text/html', '.js': 'text/javascript' }
const server = http.createServer(async ({ url }, res) => {
  const folder = url === '/pose.html' ? 'art' : url.startsWith('/three.') ? 'node_modules/three/build' : 'public'
  try {
    const body = await readFile(new URL(folder + url, root))
    res.writeHead(200, { 'Content-Type': types[extname(url)] ?? 'application/octet-stream' }).end(body)
  } catch {
    res.writeHead(404).end()
  }
})
await new Promise(done => server.listen(0, '127.0.0.1', done))
const specs = JSON.parse(await readFile(new URL('poses.json', import.meta.url)))
const wanted = process.argv.slice(2)
await mkdir(new URL('poses/', import.meta.url), { recursive: true })
const browser = await chromium.launch()
try {
  for (const name of wanted.length ? wanted : Object.keys(specs)) {
    const page = await browser.newPage()
    await page.goto(`http://127.0.0.1:${server.address().port}/pose.html`)
    await page.waitForFunction('window.pose')
    const result = await page.evaluate(spec => window.pose(spec), specs[name])
    await writeFile(new URL(`poses/${name}.json`, import.meta.url), JSON.stringify(result))
    console.log(name, result.meshes.length)
    await page.close()
  }
} finally {
  await browser.close()
  server.close()
}

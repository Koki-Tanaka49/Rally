import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

// 一覧から漏れたファイルは手元のサーバーでは見つかり、公開した後に初めて404になる。
test('画面から読み込むスクリプトは、すべて公開用のビルドに入る', async () => {
  const build = await readFile('web/build.mjs', 'utf8')
  const made = ['connection.js', 'three.module.js', 'three.core.js']
  const queue = ['safety.js', 'phone.js'], seen = new Set(queue)
  for (const file of queue) {
    if (made.includes(file)) continue
    assert.ok(build.includes(`'${file}'`), file + ' が web/build.mjs の一覧にない')
    const source = await readFile('public/' + file, 'utf8')
    for (const [, name] of source.matchAll(/(?:from|import)\s*\(?\s*['"]\.?\/([\w.-]+\.js)['"]/g))
      if (!seen.has(name)) seen.add(name), queue.push(name)
  }
  assert.ok(seen.has('game.js') && seen.has('eyes.js') && seen.has('nature.js') && seen.has('tokyo.js'), [...seen].join())
})

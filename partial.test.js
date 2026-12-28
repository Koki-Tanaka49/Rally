import test from 'node:test'
import assert from 'node:assert/strict'
import { partial } from './web/partial.js'

const ask = (range, method = 'GET') => partial(
  new Request('https://example.org/welcome.mp4', { method, headers: range ? { Range: range } : {} }),
  new Response('0123456789', { headers: { 'Content-Type': 'video/mp4', 'Content-Length': '10' } }))

test('動画の一部だけの要求には、その範囲だけを返す', async () => {
  for (const [range, body, sent] of [
    ['bytes=0-1', '01', 'bytes 0-1/10'],
    ['bytes=4-', '456789', 'bytes 4-9/10'],
    ['bytes=-3', '789', 'bytes 7-9/10'],
    ['bytes=8-99', '89', 'bytes 8-9/10'],
  ]) {
    const response = await ask(range)
    assert.equal(response.status, 206)
    assert.equal(response.headers.get('Content-Range'), sent)
    assert.equal(response.headers.get('Content-Type'), 'video/mp4')
    assert.equal(await response.text(), body)
  }
})
test('範囲の指定がないか読めなければ全体を、範囲の外なら416を返す', async () => {
  for (const range of [undefined, 'bytes=-', 'items=0-1']) {
    const response = await ask(range)
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('Accept-Ranges'), 'bytes')
    assert.equal(await response.text(), '0123456789')
  }
  const outside = await ask('bytes=10-')
  assert.equal(outside.status, 416)
  assert.equal(outside.headers.get('Content-Range'), 'bytes */10')
})

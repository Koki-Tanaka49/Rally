import test from 'node:test'
import assert from 'node:assert/strict'
import turn from './api/turn.js'

test('TURN issuance checks account usage before requesting credentials', async t => {
  for (const name of ['CF_ACCOUNT_ID', 'CF_ANALYTICS_TOKEN', 'TURN_KEY_ID', 'TURN_KEY_API_TOKEN'])
    process.env[name] = 'test'
  const origin = 'https://example.org'
  const request = new Request(origin + '/api/turn', { method: 'POST', headers: { origin } })
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-03-01T01:00:00Z') })
  let query
  let usage
  let issued = 0
  const iceServers = [{ urls: ['turn:example.org'], username: 'user', credential: 'temporary' }]
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.endsWith('/graphql')) {
      query = JSON.parse(options.body).query
      return Response.json(usage)
    }
    issued++
    return Response.json({ iceServers }, { status: 201 })
  })
  const totals = groups => ({ data: { viewer: { accounts: [{ callsTurnUsageAdaptiveGroups: groups }] } } })
  const bytes = egressBytes => totals([{ sum: { egressBytes } }])
  for (usage of [bytes(800_000_000_000), bytes(800_000_000_001)])
    assert.equal((await turn.fetch(request)).status, 429)
  for (usage of [{ data: null }, { ...bytes(0), errors: [{}] }, bytes(null), totals(null)])
    assert.equal((await turn.fetch(request)).status, 502)
  assert.equal(issued, 0)
  for (usage of [totals([]), bytes(799_999_999_999)]) {
    const response = await turn.fetch(request)
    assert.equal(response.status, 200)
    assert.match(response.headers.get('cache-control'), /no-store/)
    assert.deepEqual((await response.json()).iceServers, iceServers)
  }
  assert.equal(issued, 2)
  assert.ok(query.includes('date_geq: "2026-01-29"'))
  assert.ok(query.includes('date_leq: "2026-03-01"'))
})

test('Cloudflare routes /api/turn and preserves origin checks and headers', async () => {
  const { default: worker } = await import('./web/worker.js')
  const origin = 'https://example.org'
  assert.equal((await worker.fetch(new Request(origin + '/missing'))).status, 404)
  const response = await worker.fetch(new Request(origin + '/api/turn', { method: 'POST' }))
  assert.equal(response.status, 403)
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store')
  assert.equal(response.headers.get('X-Frame-Options'), 'DENY')
})

test('Cloudflare match counter accepts only reads and same-origin increments', async () => {
  const { default: worker, MatchCounter } = await import('./web/worker.js')
  const values = new Map()
  const kv = { get: key => values.get(key), put: (key, value) => values.set(key, value) }
  const env = { MATCHES: { getByName: () => new MatchCounter({ storage: { kv } }) } }
  const origin = 'https://example.org'
  const send = (method, source = origin) => worker.fetch(new Request(origin + '/api/matches', {
    method, headers: { Origin: source },
  }), env)
  assert.equal((await send('PUT')).status, 405)
  assert.equal((await send('POST', 'https://other.example')).status, 403)
  assert.deepEqual(await (await send('GET')).json(), { total: 0 })
  assert.deepEqual(await (await send('POST')).json(), { total: 1 })
  const response = await send('GET')
  assert.deepEqual(await response.json(), { total: 1 })
  assert.equal(response.headers.get('Cache-Control'), 'no-store')
  assert.equal(response.headers.get('X-Frame-Options'), 'DENY')
})

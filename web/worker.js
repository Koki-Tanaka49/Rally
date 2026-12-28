import turn from '../api/turn.js'
import { partial } from './partial.js'
import config from '../vercel.json' with { type: 'json' }

export class MatchCounter {
  constructor(ctx) {
    this.kv = ctx.storage.kv
  }

  fetch(request) {
    let total = this.kv.get('total') ?? 0
    if (request.method === 'POST') this.kv.put('total', ++total)
    return Response.json({ total }, { headers: { 'Cache-Control': 'no-store' } })
  }
}

async function route(request, env) {
  const { pathname, origin } = new URL(request.url)
  if (pathname === '/welcome.mp4') return partial(request, await env.ASSETS.fetch(request))
  if (pathname === '/api/turn') return turn.fetch(request)
  if (pathname !== '/api/matches') return new Response(null, { status: 404 })
  if (!['GET', 'POST'].includes(request.method))
    return new Response(null, { status: 405, headers: { Allow: 'GET, POST' } })
  if (request.method === 'POST' && request.headers.get('Origin') !== origin)
    return new Response(null, { status: 403 })
  const response = await env.MATCHES.getByName('site').fetch(request)
  return new Response(response.body, response)
}

export default {
  async fetch(request, env) {
    const response = await route(request, env)
    for (const { key, value } of config.headers[0].headers) response.headers.set(key, value)
    return response
  },
}

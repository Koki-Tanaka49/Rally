import turn from '../api/turn.js'
import config from '../vercel.json' with { type: 'json' }

export default {
  async fetch(request) {
    const response = new URL(request.url).pathname === '/api/turn'
      ? await turn.fetch(request)
      : new Response(null, { status: 404 })
    for (const { key, value } of config.headers[0].headers) response.headers.set(key, value)
    return response
  },
}

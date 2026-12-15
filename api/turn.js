const limitBytes = 800_000_000_000
const ttl = 7200

async function cloudflare(url, token, body, signal) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  })
  if (!response.ok) throw new Error('Cloudflare HTTP ' + response.status)
  return response.json()
}

async function usage(account, token, signal) {
  // Cover a full billing cycle, even when it starts partway through a UTC day.
  const today = new Date()
  const end = today.toISOString().slice(0, 10)
  today.setUTCDate(today.getUTCDate() - 31)
  const start = today.toISOString().slice(0, 10)
  const result = await cloudflare('https://api.cloudflare.com/client/v4/graphql', token, {
    query: `query($id: String!) {
      viewer {
        accounts(filter: { accountTag: $id }) {
          callsTurnUsageAdaptiveGroups(limit: 1, filter: { date_geq: "${start}", date_leq: "${end}" }) {
            sum { egressBytes }
          }
        }
      }
    }`,
    variables: { id: account },
  }, signal)
  const accounts = result.data?.viewer?.accounts
  if (result.errors?.length || accounts?.length !== 1) throw new Error('Analytics unavailable')
  const groups = accounts[0].callsTurnUsageAdaptiveGroups
  if (!Array.isArray(groups)) throw new Error('Missing TURN usage')
  if (!groups.length) return 0
  const bytes = groups[0].sum?.egressBytes
  if (groups.length !== 1 || !Number.isFinite(bytes) || bytes < 0) throw new Error('Invalid TURN usage')
  return bytes
}

export default {
  async fetch(request) {
    const reply = (status, body = null) => Response.json(body, {
      status, headers: { 'Cache-Control': 'private, no-store' },
    })
    if (request.method !== 'POST') return reply(405)
    if (request.headers.get('origin') !== new URL(request.url).origin) return reply(403)
    const { CF_ACCOUNT_ID, CF_ANALYTICS_TOKEN, TURN_KEY_ID, TURN_KEY_API_TOKEN } = process.env
    if (!CF_ACCOUNT_ID || !CF_ANALYTICS_TOKEN || !TURN_KEY_ID || !TURN_KEY_API_TOKEN) {
      console.warn('TURN configuration missing')
      return reply(503)
    }
    const signal = AbortSignal.timeout(4500)
    try {
      if (await usage(CF_ACCOUNT_ID, CF_ANALYTICS_TOKEN, signal) >= limitBytes) return reply(429)
      const url = `https://rtc.live.cloudflare.com/v1/turn/keys/${TURN_KEY_ID}/credentials/generate-ice-servers`
      const { iceServers } = await cloudflare(url, TURN_KEY_API_TOKEN, { ttl }, signal)
      if (!Array.isArray(iceServers) || !iceServers.some(server =>
        server.username && server.credential && [server.urls].flat().some(url => /^turns?:/.test(url))
      )) throw new Error('Missing TURN credentials')
      return reply(200, { iceServers, ttl })
    } catch (error) {
      console.warn('TURN unavailable', error.constructor === Error ? error.message : error.name)
      return reply(502)
    }
  },
}

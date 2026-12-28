/** iPhoneは部分取得に応じない動画を再生しない。静的配信は範囲の指定を無視するので、ここで切り出す。 */
export async function partial(request, response) {
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('Range') ?? '')
  if (response.status !== 200) return response
  const headers = new Headers(response.headers)
  headers.set('Accept-Ranges', 'bytes')
  if (request.method !== 'GET' || !range || !(range[1] || range[2])) return new Response(response.body, { headers })
  const body = await response.arrayBuffer(), size = body.byteLength
  // 「-500」は末尾の500バイトを指す。
  const from = range[1] ? +range[1] : Math.max(0, size - range[2])
  const to = range[1] && range[2] ? Math.min(+range[2], size - 1) : size - 1
  headers.delete('Content-Length')
  if (from > to) {
    headers.set('Content-Range', `bytes */${size}`)
    return new Response(null, { status: 416, headers })
  }
  headers.set('Content-Range', `bytes ${from}-${to}/${size}`)
  return new Response(body.slice(from, to + 1), { status: 206, headers })
}

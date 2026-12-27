/**
 * Classworks++ Desktop 下载加速代理（Cloudflare Pages Function）
 *
 * 访问 /gh/<tag>/<filename> 时，由 Cloudflare 边缘节点回源 GitHub Release 并流式转发，
 * 避免中国大陆用户直连 GitHub Release 速度过慢；支持 Range 断点续传。
 */
const RELEASE_BASE = 'https://github.com/system-bosd-gkj/classworks-plusplus/releases/download/'
const PASSTHROUGH_HEADERS = ['range', 'if-none-match', 'if-modified-since', 'user-agent']

function notFound() {
  return new Response('Not Found', { status: 404 })
}

export default {
  async fetch(request) {
    const url = new URL(request.url)
    if (!url.pathname.startsWith('/gh/')) return notFound()

    const assetPath = url.pathname.slice('/gh/'.length)
    if (!/^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/.test(assetPath)) return notFound()

    const headers = new Headers()
    for (const name of PASSTHROUGH_HEADERS) {
      const value = request.headers.get(name)
      if (value) headers.set(name, value)
    }

    let upstream
    try {
      upstream = await fetch(`${RELEASE_BASE}${assetPath}${url.search}`, {
        method: request.method === 'HEAD' ? 'HEAD' : 'GET',
        headers,
        redirect: 'follow',
      })
    } catch {
      return new Response('Upstream fetch failed', { status: 502 })
    }

    const responseHeaders = new Headers(upstream.headers)
    responseHeaders.delete('set-cookie')
    responseHeaders.delete('content-security-policy')
    responseHeaders.set('access-control-allow-origin', '*')
    responseHeaders.set('cache-control', 'public, max-age=86400')

    return new Response(request.method === 'HEAD' ? null : upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders,
    })
  },
}

const DEFAULT_UPSTREAM = 'https://kv-service.wuyuan.dev'

const CORS_ALLOW_HEADERS = [
  'Content-Type',
  'Authorization',
  'X-Requested-With',
  'Accept',
  'X-App-Token',
  'X-KV-Token',
  'X-Site-Key',
  'X-Device-UUID',
  'X-Device-Password',
  'X-Classworks-App-Token',
].join(', ')

function corsHeaders(request) {
  const origin = request.headers.get('Origin')
  const headers = {
    'Access-Control-Allow-Origin': origin || '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers':
      request.headers.get('Access-Control-Request-Headers') || CORS_ALLOW_HEADERS,
    'Access-Control-Expose-Headers': 'ratelimit-policy, retry-after, ratelimit',
    'Access-Control-Max-Age': '86400',
  }
  if (origin) {
    headers['Access-Control-Allow-Credentials'] = 'true'
    headers.Vary = 'Origin'
  }
  return headers
}

function applyCors(response, request) {
  const origin = request.headers.get('Origin')
  const headers = new Headers(response.headers)
  headers.set('Access-Control-Allow-Origin', origin || '*')
  headers.set('Access-Control-Expose-Headers', 'ratelimit-policy, retry-after, ratelimit')
  if (origin) {
    headers.set('Access-Control-Allow-Credentials', 'true')
    const vary = headers.get('Vary')
    if (!vary) headers.set('Vary', 'Origin')
    else if (!/origin/i.test(vary)) headers.set('Vary', `${vary}, Origin`)
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

export default {
  async fetch(request, env) {
    const upstreamOrigin = (env && env.UPSTREAM_ORIGIN) || DEFAULT_UPSTREAM
    const url = new URL(request.url)

    if (url.pathname === '/__proxy/health') {
      return new Response(
        JSON.stringify({
          ok: true,
          upstream: upstreamOrigin,
          time: Date.now(),
        }),
        {
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            ...corsHeaders(request),
          },
        },
      )
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request) })
    }

    const target = new URL(request.url)
    const upstream = new URL(upstreamOrigin)
    target.protocol = upstream.protocol
    target.hostname = upstream.hostname
    target.port = upstream.port

    const headers = new Headers(request.headers)
    headers.delete('host')
    const clientIp = request.headers.get('CF-Connecting-IP')
    if (clientIp) headers.set('X-Forwarded-For', clientIp)

    const init = {
      method: request.method,
      headers,
      redirect: 'manual',
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      init.body = request.body
    }

    try {
      const upstreamResponse = await fetch(target.toString(), init)
      return applyCors(upstreamResponse, request)
    } catch (error) {
      return new Response(
        JSON.stringify({
          success: false,
          message: 'Classworks KV 代理暂时无法连接上游服务',
          details: String(error && error.message ? error.message : error),
        }),
        {
          status: 502,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            ...corsHeaders(request),
          },
        },
      )
    }
  },
}

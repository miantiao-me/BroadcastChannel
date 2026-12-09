import { getTargetWhitelist } from './env'

const DEFAULT_TARGET_WHITELIST = [
  't.me',
  'telegram.org',
  'telegram.me',
  'telegram.dog',
  'cdn-telegram.org',
  'telesco.pe',
  'yandex.ru',
]

const FORWARDED_REQUEST_HEADERS = new Set([
  'accept',
  'accept-language',
  'if-modified-since',
  'if-none-match',
  'range',
  'user-agent',
])

const FORWARDED_RESPONSE_HEADERS = new Set([
  'accept-ranges',
  'cache-control',
  'content-length',
  'content-range',
  'content-type',
  'etag',
  'expires',
  'last-modified',
])

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308])
const MAX_REDIRECTS = 3
const BLOCKED_MEDIA_TYPES = new Set(['text/html', 'application/xhtml+xml'])

export function resolveStaticProxyTarget(rawTarget: string): URL {
  const normalizedTarget = rawTarget.startsWith('//') ? `https:${rawTarget}` : rawTarget
  return new URL(normalizedTarget)
}

export function isStaticProxyWhitelisted(target: URL): boolean {
  const isAllowedProtocol = target.protocol === 'http:' || target.protocol === 'https:'
  const targetWhitelist = [
    ...DEFAULT_TARGET_WHITELIST,
    ...getTargetWhitelist(import.meta.env),
  ]
  return isAllowedProtocol && targetWhitelist.some(domain => target.hostname === domain || target.hostname.endsWith(`.${domain}`))
}

function getForwardedRequestHeaders(request: Request): Headers {
  const headers = new Headers()

  for (const [key, value] of request.headers.entries()) {
    if (FORWARDED_REQUEST_HEADERS.has(key.toLowerCase())) {
      headers.set(key, value)
    }
  }

  return headers
}

function getSafeResponseHeaders(upstreamHeaders: Headers): Headers {
  const headers = new Headers()

  for (const [key, value] of upstreamHeaders.entries()) {
    if (FORWARDED_RESPONSE_HEADERS.has(key.toLowerCase())) {
      headers.set(key, value)
    }
  }

  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('Content-Security-Policy', 'default-src \'none\'; sandbox')
  headers.set('Cross-Origin-Resource-Policy', 'cross-origin')
  headers.set('Referrer-Policy', 'no-referrer')

  return headers
}

function getNormalizedMediaType(contentType: string | null): string {
  return contentType?.split(';', 1)[0]?.trim().toLowerCase() ?? ''
}

export async function createStaticProxyResponse(request: Request, rawTarget: string): Promise<Response> {
  let target: URL

  try {
    target = resolveStaticProxyTarget(rawTarget)
  }
  catch {
    return new Response('Invalid proxy target', { status: 400 })
  }

  if (!isStaticProxyWhitelisted(target)) {
    return new Response('Proxy target not allowed', { status: 403 })
  }

  const requestHeaders = getForwardedRequestHeaders(request)
  let currentTarget = target
  let response: Response | undefined

  // Validate every redirect hop manually (Cloudflare Workers rejects redirect: 'error').
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    try {
      response = await fetch(currentTarget.toString(), {
        headers: requestHeaders,
        redirect: 'manual',
      })
    }
    catch {
      return new Response('Upstream fetch failed', { status: 502 })
    }

    if (!REDIRECT_STATUSES.has(response.status)) {
      break
    }

    const location = response.headers.get('location')
    if (!location) {
      return new Response('Upstream redirect missing location', { status: 502 })
    }

    if (hop === MAX_REDIRECTS) {
      return new Response('Too many upstream redirects', { status: 502 })
    }

    try {
      currentTarget = new URL(location, currentTarget)
    }
    catch {
      return new Response('Invalid redirect target', { status: 502 })
    }

    if (!isStaticProxyWhitelisted(currentTarget)) {
      return new Response('Proxy target not allowed', { status: 403 })
    }
  }

  if (!response) {
    return new Response('Upstream fetch failed', { status: 502 })
  }

  if (BLOCKED_MEDIA_TYPES.has(getNormalizedMediaType(response.headers.get('content-type')))) {
    return new Response('Unsupported proxy media type', {
      status: 415,
      headers: {
        'X-Content-Type-Options': 'nosniff',
      },
    })
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: getSafeResponseHeaders(response.headers),
  })
}

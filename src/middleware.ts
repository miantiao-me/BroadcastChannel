import { defineMiddleware } from 'astro/middleware'

function getEncodedTagSearchQuery(pathname: string): string {
  if (!pathname.startsWith('/search/%23')) {
    return ''
  }

  try {
    return decodeURIComponent(pathname.slice('/search/'.length))
  }
  catch {
    return ''
  }
}

export function isHtmlResponse(response: Response): boolean {
  return response.headers.get('content-type')?.includes('text/html') ?? false
}

export function shouldApplyDefaultCache(response: Response): boolean {
  return response.status >= 200 && response.status < 400 && !response.headers.has('Cache-Control')
}

export const onRequest = defineMiddleware(async (context, next) => {
  const isDataPath = /\.(?:json|xml)$/.test(context.url.pathname)

  if (isDataPath && context.request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
        'Access-Control-Allow-Headers': '*',
      },
    })
  }

  context.locals.SITE_URL = `${import.meta.env.SITE ?? ''}${import.meta.env.BASE_URL}`
  context.locals.RSS_URL = `${context.locals.SITE_URL}rss.xml`
  context.locals.ATOM_URL = `${context.locals.SITE_URL}atom.xml`
  context.locals.RSS_PREFIX = ''

  const querySearch = context.url.searchParams.get('q') || ''
  const legacyTagSearch = getEncodedTagSearchQuery(context.url.pathname)
  const pathSearch = context.params.q || ''
  const searchQuery = querySearch || legacyTagSearch || pathSearch

  if (context.url.pathname.startsWith('/search') && searchQuery.startsWith('#')) {
    const tag = searchQuery.replace('#', '')
    context.locals.RSS_URL = `${context.locals.SITE_URL}rss.xml?tag=${encodeURIComponent(tag)}`
    context.locals.ATOM_URL = `${context.locals.SITE_URL}atom.xml?tag=${encodeURIComponent(tag)}`
    context.locals.RSS_PREFIX = `${tag} | `
  }

  const originalResponse = legacyTagSearch
    ? await context.rewrite(`/search/result?q=${encodeURIComponent(legacyTagSearch)}`)
    : await next()

  if (originalResponse.bodyUsed) {
    return originalResponse
  }

  const needsHtmlHeaders = isHtmlResponse(originalResponse)
  const needsCacheHeaders = shouldApplyDefaultCache(originalResponse)

  if (!isDataPath && !needsHtmlHeaders && !needsCacheHeaders) {
    return originalResponse
  }

  // Response.redirect() and fetched responses have immutable headers; copy before adding ours.
  const response = new Response(originalResponse.body, {
    status: originalResponse.status,
    statusText: originalResponse.statusText,
    headers: originalResponse.headers,
  })

  if (isDataPath) {
    response.headers.set('Access-Control-Allow-Origin', '*')
    response.headers.set('Cross-Origin-Resource-Policy', 'cross-origin')
    response.headers.set('X-Content-Type-Options', 'nosniff')
  }

  if (needsHtmlHeaders) {
    const basePath = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')
    response.headers.set('Speculation-Rules', `"${basePath}/rules/prefetch.json"`)
    response.headers.set('X-Content-Type-Options', 'nosniff')
    response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
    response.headers.set('Permissions-Policy', 'camera=(), geolocation=(), microphone=()')
    response.headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups')
    response.headers.set('Cross-Origin-Resource-Policy', 'same-origin')
    response.headers.set('X-Frame-Options', 'DENY')
    if (!response.headers.has('Content-Security-Policy')) {
      response.headers.set('Content-Security-Policy', 'frame-ancestors \'none\'; object-src \'none\'; base-uri \'none\'')
    }
  }

  if (needsCacheHeaders) {
    response.headers.set('Cache-Control', 'public, max-age=300, s-maxage=300')
    if (!response.headers.has('X-Content-Type-Options')) {
      response.headers.set('X-Content-Type-Options', 'nosniff')
    }
    if (!response.headers.has('Referrer-Policy')) {
      response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
    }
  }

  return response
})

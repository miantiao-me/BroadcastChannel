import { afterEach, describe, expect, it, vi } from 'vitest'
import { createStaticProxyResponse, isStaticProxyWhitelisted, resolveStaticProxyTarget } from './static-proxy'

describe('static proxy target handling', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('accepts whitelisted Telegram CDN targets', () => {
    vi.stubEnv('TARGET_WHITELIST', undefined)

    expect(isStaticProxyWhitelisted(new URL('https://cdn-telegram.org/a.png'))).toBe(true)
  })

  it('continues to accept t.me and telegram.me targets', () => {
    expect(isStaticProxyWhitelisted(new URL('https://t.me/i/emoji/1.webp'))).toBe(true)
    expect(isStaticProxyWhitelisted(new URL('https://telegram.me/i/emoji/1.webp'))).toBe(true)
  })

  it('rejects lookalike domains', () => {
    expect(isStaticProxyWhitelisted(new URL('https://eviltelegram.org/a.png'))).toBe(false)
  })

  it('appends configured domains and their subdomains', () => {
    vi.stubEnv('TARGET_WHITELIST', 'a.com,b.com')

    expect(isStaticProxyWhitelisted(new URL('https://a.com/a.png'))).toBe(true)
    expect(isStaticProxyWhitelisted(new URL('http://cdn.a.com/a.png'))).toBe(true)
    expect(isStaticProxyWhitelisted(new URL('https://b.com/a.png'))).toBe(true)
    expect(isStaticProxyWhitelisted(new URL('https://assets.b.com/a.png'))).toBe(true)
    expect(isStaticProxyWhitelisted(new URL('https://t.me/a.png'))).toBe(true)
  })

  it('rejects configured-domain lookalikes and unsupported protocols', () => {
    vi.stubEnv('TARGET_WHITELIST', 'a.com')

    expect(isStaticProxyWhitelisted(new URL('https://evila.com/a.png'))).toBe(false)
    expect(isStaticProxyWhitelisted(new URL('https://a.com.evil.example/a.png'))).toBe(false)
    expect(isStaticProxyWhitelisted(new URL('ftp://a.com/a.png'))).toBe(false)
  })

  it('does not allow invalid configured entries', () => {
    vi.stubEnv('TARGET_WHITELIST', 'https://evil.example,evil.example:443,*.evil.example,127.0.0.1,localhost')

    expect(isStaticProxyWhitelisted(new URL('https://evil.example/a.png'))).toBe(false)
    expect(isStaticProxyWhitelisted(new URL('https://sub.evil.example/a.png'))).toBe(false)
    expect(isStaticProxyWhitelisted(new URL('https://127.0.0.1/a.png'))).toBe(false)
    expect(isStaticProxyWhitelisted(new URL('https://localhost/a.png'))).toBe(false)
    expect(isStaticProxyWhitelisted(new URL('https://telegram.me/a.png'))).toBe(true)
  })

  it('normalizes protocol-relative targets to HTTPS', () => {
    expect(resolveStaticProxyTarget('//cdn-telegram.org/a.png').toString()).toBe('https://cdn-telegram.org/a.png')
  })
})

describe('static proxy response hardening', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('strips unsafe upstream headers and attaches sandbox/nosniff headers', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('image-bytes', {
      status: 200,
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': 'public, max-age=3600',
        'Set-Cookie': 'session=evil; Path=/',
      },
    })))

    const response = await createStaticProxyResponse(new Request('https://site.example/static/test'), 'https://cdn-telegram.org/a.webp')

    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toBe('image/webp')
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=3600')
    expect(response.headers.has('Set-Cookie')).toBe(false)
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(response.headers.get('Content-Security-Policy')).toBe('default-src \'none\'; sandbox')
    expect(response.headers.get('Cross-Origin-Resource-Policy')).toBe('cross-origin')
    expect(response.headers.get('Referrer-Policy')).toBe('no-referrer')
  })

  it('rejects HTML responses from whitelisted domains', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<script>alert(1)</script>', {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    })))

    const response = await createStaticProxyResponse(new Request('https://site.example/static/test'), 'https://t.me/channel')

    expect(response.status).toBe(415)
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff')
  })

  it('blocks redirects to non-whitelisted domains and allows whitelisted hops', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { Location: 'https://evil.example/payload.jpg' } }))
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { Location: 'https://cdn-telegram.org/final.webp' } }))
      .mockResolvedValueOnce(new Response('ok', { status: 200, headers: { 'Content-Type': 'image/webp' } }))
    vi.stubGlobal('fetch', fetchMock)

    const blocked = await createStaticProxyResponse(new Request('https://site.example/static/test'), 'https://t.me/redirect')
    expect(blocked.status).toBe(403)
    expect(fetchMock).toHaveBeenCalledWith('https://t.me/redirect', expect.objectContaining({ redirect: 'manual' }))

    const allowed = await createStaticProxyResponse(new Request('https://site.example/static/test'), 'https://t.me/good')
    expect(allowed.status).toBe(200)
    expect(await allowed.text()).toBe('ok')
  })
})

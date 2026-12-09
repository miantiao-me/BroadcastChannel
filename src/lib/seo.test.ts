import { describe, expect, it } from 'vitest'
import { getPageSeo, getSitemapUrl, resolveSiteUrl } from './seo'

describe('page SEO', () => {
  it('uses the request URL to resolve relative site URLs and canonical paths', () => {
    const result = getPageSeo({
      siteUrl: '/blog/',
      url: new URL('https://preview.example/blog/posts/1?source=test'),
    })

    expect(result.canonical).toBe('https://preview.example/blog/posts/1')
  })

  it('uses the same-origin static proxy for channel avatar favicons instead of wsrv.nl', () => {
    const result = getPageSeo({
      channel: {
        title: 'Channel',
        description: '',
        descriptionHTML: null,
        avatar: 'https://cdn-telegram.org/avatar.jpg',
        posts: [],
      },
      siteUrl: '/',
      url: new URL('https://preview.example/'),
    })

    const iconLink = result.seoParams.extend.link.find(link => link.rel === 'icon')
    expect(iconLink?.href).toBe('https://preview.example/static/https://cdn-telegram.org/avatar.jpg')
    expect(iconLink?.href).not.toContain('wsrv.nl')
  })
})

describe('sitemap URL helpers', () => {
  it('resolves relative site URLs against the request origin', () => {
    const siteUrl = resolveSiteUrl('/blog/', 'https://preview.example')

    expect(getSitemapUrl(siteUrl, 'posts/1')).toBe('https://preview.example/blog/posts/1')
  })

  it('uses absolute site URLs instead of the request origin', () => {
    const siteUrl = resolveSiteUrl('https://site.example/blog/', 'https://preview.example')

    expect(getSitemapUrl(siteUrl, 'posts/1')).toBe('https://site.example/blog/posts/1')
  })

  it('keeps configured subpaths for sitemap index URLs', () => {
    const siteUrl = resolveSiteUrl('/blog/', 'https://preview.example')

    expect(getSitemapUrl(siteUrl, 'sitemap/20.xml')).toBe('https://preview.example/blog/sitemap/20.xml')
  })
})

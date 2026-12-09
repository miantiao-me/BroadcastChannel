import type { APIRoute } from 'astro'
import { getEnv } from '../../lib/env'

function withBasePath(basePath: string, path: string): string {
  if (path === '/') {
    return basePath ? `${basePath}/` : '/'
  }
  return `${basePath}${path}`
}

export const GET: APIRoute = () => {
  const basePath = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')
  const hasTags = Boolean(getEnv(import.meta.env, 'TAGS'))
  const hasLinks = Boolean(getEnv(import.meta.env, 'LINKS'))

  const prerenderMatches = [
    withBasePath(basePath, '/'),
    ...(hasTags ? [withBasePath(basePath, '/tags')] : []),
    ...(hasLinks ? [withBasePath(basePath, '/links')] : []),
  ]

  const prefetchMatches = [
    withBasePath(basePath, '/posts/*'),
    withBasePath(basePath, '/before/*'),
    withBasePath(basePath, '/after/*'),
    ...prerenderMatches,
  ]

  const exclusions = [
    { not: { selector_matches: '.do-not-prefetch' } },
    { not: { selector_matches: '[rel~=nofollow]' } },
  ]

  return Response.json({
    tag: 'broadcastchannel-nav',
    prerender: [
      {
        where: {
          and: [
            { href_matches: prerenderMatches },
            ...exclusions,
          ],
        },
        eagerness: 'moderate',
      },
    ],
    prefetch: [
      {
        where: {
          and: [
            { href_matches: prefetchMatches },
            ...exclusions,
          ],
        },
        eagerness: 'moderate',
      },
    ],
  }, {
    headers: {
      'Content-Type': 'application/speculationrules+json',
    },
  })
}

import type { APIRoute } from 'astro'
import { buildAtomFeed, getFeedData } from '../lib/feed'

export const GET: APIRoute = async (context) => {
  const feed = buildAtomFeed(await getFeedData(context))

  return new Response(feed, {
    headers: {
      'Cache-Control': 'public, max-age=3600',
      'Content-Type': 'application/atom+xml; charset=utf-8',
    },
  })
}

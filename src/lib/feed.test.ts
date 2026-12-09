import type { ChannelInfo, Post } from '../types'
import { describe, expect, it } from 'vitest'
import { buildAtomFeed, buildJsonFeed } from './feed'

describe('json feed builder', () => {
  it('emits JSON Feed 1.1 metadata and valid item fields', () => {
    const channel: ChannelInfo = {
      posts: [],
      title: 'Channel title',
      description: 'Channel description',
      descriptionHTML: null,
      avatar: undefined,
    }
    const posts: Post[] = [{
      id: '123',
      title: 'Post title',
      type: 'text',
      datetime: '2026-01-02T03:04:05.000Z',
      tags: ['tag'],
      text: 'Post text',
      description: 'Post summary',
      content: '<p>Hello</p><pre class="code"><code class="language-js"><span class="token keyword">const</span></code></pre><script>alert(1)</script>',
      reactions: [],
    }]

    const feed = buildJsonFeed({
      channel,
      posts,
      siteUrl: new URL('https://example.com/blog/'),
      title: 'Feed title',
    })

    expect(feed).toMatchObject({
      version: 'https://jsonfeed.org/version/1.1',
      title: 'Feed title',
      home_page_url: 'https://example.com/blog/',
      feed_url: 'https://example.com/blog/rss.json',
    })
    expect(feed.items).toHaveLength(1)
    expect(feed.items[0]).toMatchObject({
      id: 'https://example.com/blog/posts/123',
      url: 'https://example.com/blog/posts/123',
      title: 'Post title',
      summary: 'Post summary',
      tags: ['tag'],
      content_html: '<p>Hello</p><pre class="code"><code class="language-js"><span class="token keyword">const</span></code></pre>',
    })
    expect(typeof feed.items[0]?.date_published).toBe('string')
  })
})

describe('atom feed builder', () => {
  it('emits valid RFC 4287 Atom 1.0 XML with sanitized escaped HTML and fallback titles', () => {
    const channel: ChannelInfo = {
      posts: [],
      title: 'Channel & Notes',
      description: 'Updates <daily>',
      descriptionHTML: null,
      avatar: undefined,
    }
    const posts: Post[] = [
      {
        id: '124',
        title: '',
        type: 'text',
        datetime: '2026-01-03T04:05:06.000Z',
        tags: ['photo'],
        text: '',
        content: '<img src="/static/https://cdn.example/a.jpg" alt="Photo" /><dialog class="modal"><img class="modal-img" src="/static/https://cdn.example/a.jpg" /></dialog>',
        reactions: [],
      },
      {
        id: '123',
        title: 'Post <1> & "quote"',
        type: 'text',
        datetime: '2026-01-02T03:04:05.000Z',
        tags: ['tag&1'],
        text: 'Post text',
        description: 'Summary text',
        content: '<p>Hello</p><script>alert(1)</script>',
        reactions: [],
      },
    ]

    const xml = buildAtomFeed({
      channel,
      posts,
      siteUrl: new URL('https://example.com/blog/'),
      title: 'astro | Channel & Notes',
      tag: 'astro',
    })

    expect(xml).toContain('<?xml version="1.0" encoding="utf-8"?>')
    expect(xml).toContain('<feed xmlns="http://www.w3.org/2005/Atom">')
    expect(xml).toContain('<id>https://example.com/blog/atom.xml?tag=astro</id>')
    expect(xml).toContain('<title>astro | Channel &amp; Notes</title>')
    expect(xml).toContain('<subtitle>Updates &lt;daily&gt;</subtitle>')
    expect(xml).toContain('<updated>2026-01-03T04:05:06.000Z</updated>')
    expect(xml).toContain('<link href="https://example.com/blog/" rel="alternate" type="text/html" />')
    expect(xml).toContain('<link href="https://example.com/blog/atom.xml?tag=astro" rel="self" type="application/atom+xml" />')
    expect(xml).toContain('<name>Channel &amp; Notes</name>')
    expect(xml).toContain('<title>Post #124</title>')
    expect(xml).toContain('<title>Post &lt;1&gt; &amp; &quot;quote&quot;</title>')
    expect(xml).toContain('<category term="tag&amp;1" />')
    expect(xml).toContain('<summary>Summary text</summary>')
    expect(xml).toContain('<content type="html">&lt;p&gt;Hello&lt;/p&gt;</content>')
    expect(xml).not.toContain('alert(1)')
    expect(xml).not.toContain('modal-img')
  })
})

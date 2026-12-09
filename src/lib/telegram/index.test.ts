import type { Post } from '../../types'
import { load } from 'cheerio'
import { describe, expect, it } from 'vitest'
import { extractPaginationCursors, isRenderablePost } from './index'

function createPost(overrides: Partial<Post> = {}): Post {
  return {
    id: '123',
    title: 'Title',
    type: 'text',
    datetime: '2026-01-02T03:04:05.000Z',
    tags: [],
    text: 'Text',
    content: '<p>Text</p>',
    reactions: [],
    ...overrides,
  }
}

describe('post renderability', () => {
  it('accepts text posts with an id and content', () => {
    expect(isRenderablePost(createPost())).toBe(true)
  })

  it('rejects posts without an id', () => {
    expect(isRenderablePost(createPost({ id: '' }))).toBe(false)
  })

  it('rejects posts without content', () => {
    expect(isRenderablePost(createPost({ content: '' }))).toBe(false)
  })

  it('rejects service posts', () => {
    expect(isRenderablePost(createPost({ type: 'service' }))).toBe(false)
  })

  it('rejects nullish posts', () => {
    expect(isRenderablePost(null)).toBe(false)
    expect(isRenderablePost(undefined)).toBe(false)
  })
})

describe('pagination cursors', () => {
  it('extracts both before and after cursors for middle pages', () => {
    const $ = load(`
      <a href="/s/demo?before=836" class="tme_messages_more js-messages_more" data-before="836"></a>
      <a href="/s/demo?after=855" class="tme_messages_more js-messages_more" data-after="855"></a>
    `, {}, false)

    expect(extractPaginationCursors($)).toEqual({
      beforeCursor: '836',
      afterCursor: '855',
    })
  })

  it('omits afterCursor on the newest page and beforeCursor on the oldest page', () => {
    const newest = load('<a href="/s/demo?before=856" class="tme_messages_more" data-before="856"></a>', {}, false)
    const oldest = load('<a href="/s/demo?after=18" class="tme_messages_more" data-after="18"></a>', {}, false)
    const invalid = load('<a class="tme_messages_more" data-before="../evil" data-after=""></a>', {}, false)

    expect(extractPaginationCursors(newest)).toEqual({ beforeCursor: '856', afterCursor: undefined })
    expect(extractPaginationCursors(oldest)).toEqual({ beforeCursor: undefined, afterCursor: '18' })
    expect(extractPaginationCursors(invalid)).toEqual({ beforeCursor: undefined, afterCursor: undefined })
  })
})

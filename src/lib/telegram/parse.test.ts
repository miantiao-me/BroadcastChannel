import { load } from 'cheerio'
import { describe, expect, it } from 'vitest'
import { extractPost } from './parse'

const TELEGRAM_POST_HTML = `
  <div class="tgme_widget_message_wrap">
    <div class="tgme_widget_message" data-post="ExampleChannel/42">
      <div class="tgme_widget_message_text js-message_text">Release notes。Details for <a href="?q=%23release">#release</a> and <a href="?q=%23astro">#astro</a></div>
      <a class="tgme_widget_message_date"><time datetime="2026-07-14T08:30:00+00:00"></time></a>
      <div class="tgme_widget_message_reactions"><span class="tgme_reaction"><span class="emoji"><b>👍</b></span>7</span></div>
    </div>
  </div>
`

async function extractContent(html: string) {
  const $ = load(`
    <div class="tgme_widget_message_wrap">
      <div class="tgme_widget_message" data-post="ExampleChannel/42">
        <div class="tgme_widget_message_text js-message_text">${html}</div>
      </div>
    </div>
  `)

  return extractPost($, $('.tgme_widget_message_wrap').get(0) ?? null, {
    channel: 'ExampleChannel',
    telegramHost: 'telegram.me',
    staticProxy: '/static/',
    reactionsEnabled: false,
  })
}

function normalizedContent(post: Awaited<ReturnType<typeof extractContent>>) {
  return load(`<div id="content">${post.content}</div>`)('#content')
}

describe('extractPost', () => {
  it('extracts stable Telegram post fields and rewrites tag links', async () => {
    const $ = load(TELEGRAM_POST_HTML)
    const item = $('.tgme_widget_message_wrap').get(0) ?? null

    const post = await extractPost($, item, {
      channel: 'ExampleChannel',
      telegramHost: 'telegram.me',
      staticProxy: '/static/',
      reactionsEnabled: false,
    })

    expect(post.id).toBe('42')
    expect(post.title).toBe('Release notes')
    expect(post.datetime).toBe('2026-07-14T08:30:00+00:00')
    expect(post.tags).toEqual(['release', 'astro'])
    expect(post.text).toBe('Release notes。Details for #release and #astro')
    expect(post.content).toBe('<span class="post-title-source">Release notes。</span>Details for <a href="/search/result?q=%23release">#release</a> and <a href="/search/result?q=%23astro">#astro</a>')
    expect(post.reactions).toEqual([])
  })

  it('uses only the first segment across consecutive breaks', async () => {
    const post = await extractContent('First title<br><br>Second paragraph<br>More text')
    const content = normalizedContent(post)

    expect(post.title).toBe('First title')
    expect(post.text).toBe('First titleSecond paragraphMore text')
    expect(content.text()).toBe(post.text)
    expect(content.find('.post-title-source').text()).toBe('First title')
    expect(content.find('br')).toHaveLength(3)
  })

  it('treats top-level blocks as separate title segments', async () => {
    const post = await extractContent('<p>Block title</p><p>Body paragraph</p>')
    const content = normalizedContent(post)

    expect(post.title).toBe('Block title')
    expect(post.text).toBe('Block titleBody paragraph')
    expect(content.text()).toBe(post.text)
    expect(content.find('p')).toHaveLength(2)
    expect(content.find('p').eq(1).text()).toBe('Body paragraph')
  })

  it('includes the full stop in the hidden source without truncating post text', async () => {
    const post = await extractContent('Sentence title。Body remains。')
    const content = normalizedContent(post)

    expect(post.title).toBe('Sentence title')
    expect(post.text).toBe('Sentence title。Body remains。')
    expect(content.text()).toBe(post.text)
    expect(content.find('.post-title-source').text()).toBe('Sentence title。')
  })

  it('stops before a URL and leaves its link visible', async () => {
    const post = await extractContent('Link title <a href="https://example.com/path">https://example.com/path</a> after')
    const content = normalizedContent(post)
    const link = content.find('a[href="https://example.com/path"]')

    expect(post.title).toBe('Link title ')
    expect(post.text).toBe('Link title https://example.com/path after')
    expect(content.text()).toBe(post.text)
    expect(content.find('.post-title-source').text()).toBe('Link title ')
    expect(link.text()).toBe('https://example.com/path')
    expect(link.closest('.post-title-source')).toHaveLength(0)
  })

  it('preserves inline formatting while marking a safely splittable title', async () => {
    const post = await extractContent('<strong>Formatted</strong> title。Body')
    const content = normalizedContent(post)

    expect(post.title).toBe('Formatted title')
    expect(post.text).toBe('Formatted title。Body')
    expect(content.text()).toBe(post.text)
    expect(content.find('strong').text()).toBe('Formatted')
    expect(content.find('.post-title-source').text()).toBe('Formatted title。')
  })

  it('keeps an interactive title unchanged instead of wrapping it', async () => {
    const post = await extractContent('<a href="https://example.com/story">Linked title</a>。Body')
    const content = normalizedContent(post)

    expect(post.title).toBe('Linked title')
    expect(post.text).toBe('Linked title。Body')
    expect(content.text()).toBe(post.text)
    expect(content.find('a[href="https://example.com/story"]').text()).toBe('Linked title')
    expect(content.find('.post-title-source')).toHaveLength(0)
  })

  it.each([
    ['code block', '<pre>console.log(\'Hello\')</pre>'],
    ['inline code', '<code>pnpm build</code>。Body'],
    ['quote', '<blockquote>Quoted title</blockquote>Body'],
  ])('keeps a %s title unwrapped so hidden title sources cannot hide it', async (_, html) => {
    const post = await extractContent(html)
    const content = normalizedContent(post)

    expect(post.title).not.toBe('')
    expect(content.text()).toBe(post.text)
    expect(content.find('.post-title-source')).toHaveLength(0)
  })

  it('marks a title-only post without removing its content', async () => {
    const post = await extractContent('Only title')
    const content = normalizedContent(post)

    expect(post.title).toBe('Only title')
    expect(post.text).toBe('Only title')
    expect(content.text()).toBe('Only title')
    expect(content.find('.post-title-source').text()).toBe('Only title')
  })

  it('drops a dangling forwarded-from wrapper when upstream omits the source name', async () => {
    const $ = load(`
      <div class="tgme_widget_message_wrap">
        <div class="tgme_widget_message" data-post="ExampleChannel/42">
          <div class="tgme_widget_message_forwarded_from">Forwarded from <span class="tgme_widget_message_forwarded_from_name"></span></div>
          <div class="tgme_widget_message_text js-message_text">Body</div>
        </div>
      </div>
    `)
    const post = await extractPost($, $('.tgme_widget_message_wrap').get(0) ?? null, {
      channel: 'ExampleChannel',
      telegramHost: 'telegram.me',
      staticProxy: '/static/',
      reactionsEnabled: false,
    })

    expect(post?.content).not.toContain('tgme_widget_message_forwarded_from')
  })

  it('skips empty segments and preserves media-only content', async () => {
    const post = await extractContent('<br><p>   </p><img src="https://example.com/image.jpg" alt="Example">')
    const content = normalizedContent(post)

    expect(post.title).toBe('')
    expect(post.text).toBe('   ')
    expect(content.text()).toBe(post.text)
    expect(content.find('img').attr('src')).toBe('https://example.com/image.jpg')
    expect(content.find('.post-title-source')).toHaveLength(0)
  })

  it('emits dialog popovers, LCP fetchpriority, and lazy offscreen video/audio attributes', async () => {
    const html = `
      <div class="tgme_widget_message_wrap">
        <div class="tgme_widget_message" data-post="ExampleChannel/99">
          <a class="tgme_widget_message_photo_wrap" style="width:800px;background-image:url('https://cdn-telegram.org/a.jpg')"><i style="padding-top:75%"></i></a>
          <a class="tgme_widget_message_photo_wrap" style="width:800px;background-image:url('https://cdn-telegram.org/b.jpg')"><i style="padding-top:75%"></i></a>
          <div class="tgme_widget_message_video_wrap" style="width:640px"><i class="tgme_widget_message_video_thumb" style="padding-top:56.25%;background-image:url('https://cdn-telegram.org/poster.jpg')"></i><video src="https://cdn-telegram.org/clip.mp4"></video></div>
          <audio class="tgme_widget_message_voice" src="https://cdn-telegram.org/voice.ogg"></audio>
          <div class="tgme_widget_message_text js-message_text">Media post</div>
        </div>
      </div>
    `

    const $first = load(html)
    const firstPost = await extractPost($first, $first('.tgme_widget_message_wrap').get(0) ?? null, {
      channel: 'ExampleChannel',
      telegramHost: 'telegram.me',
      staticProxy: '/static/',
      index: 0,
      reactionsEnabled: false,
    })
    const first = normalizedContent(firstPost)

    expect(first.find('dialog.modal')).toHaveLength(2)
    expect(first.find('.image-preview-button').eq(0).attr('aria-label')).toContain('(1 of 2)')
    expect(first.find('.image-preview-button').eq(1).attr('aria-label')).toContain('(2 of 2)')
    expect(first.find('.image-preview-button img').eq(0).attr('fetchpriority')).toBe('high')
    expect(first.find('.image-preview-button img').eq(0).attr('loading')).toBeUndefined()
    expect(first.find('.modal-img').eq(0).attr('fetchpriority')).toBe('low')
    expect(first.find('video').attr('poster')).toBe('/static/https://cdn-telegram.org/poster.jpg')
    expect(first.find('video').attr('width')).toBe('640')
    expect(first.find('video').attr('height')).toBe('360')
    expect(first.find('video').attr('preload')).toBe('metadata')
    expect(first.find('video').attr('loading')).toBeUndefined()
    expect(first.find('audio').attr('preload')).toBe('metadata')
    expect(first.find('audio').attr('loading')).toBeUndefined()

    const $later = load(html)
    const laterPost = await extractPost($later, $later('.tgme_widget_message_wrap').get(0) ?? null, {
      channel: 'ExampleChannel',
      telegramHost: 'telegram.me',
      staticProxy: '/static/',
      index: 3,
      reactionsEnabled: false,
    })
    const later = normalizedContent(laterPost)

    expect(later.find('.image-preview-button img').eq(0).attr('fetchpriority')).toBeUndefined()
    expect(later.find('.image-preview-button img').eq(0).attr('loading')).toBe('lazy')
    expect(later.find('video').attr('preload')).toBe('none')
    expect(later.find('video').attr('loading')).toBe('lazy')
    expect(later.find('audio').attr('preload')).toBe('none')
    expect(later.find('audio').attr('loading')).toBe('lazy')
  })

  it('wires 0-JS prev/next radio slides for multi-image popovers and omits them for single images', async () => {
    const multiHtml = `
      <div class="tgme_widget_message_wrap">
        <div class="tgme_widget_message" data-post="ExampleChannel/100">
          <a class="tgme_widget_message_photo_wrap" style="width:800px;background-image:url('https://cdn-telegram.org/1.jpg')"><i style="padding-top:75%"></i></a>
          <a class="tgme_widget_message_photo_wrap" style="width:800px;background-image:url('https://cdn-telegram.org/2.jpg')"><i style="padding-top:75%"></i></a>
          <a class="tgme_widget_message_photo_wrap" style="width:800px;background-image:url('https://cdn-telegram.org/3.jpg')"><i style="padding-top:75%"></i></a>
          <div class="tgme_widget_message_text js-message_text">Gallery</div>
        </div>
      </div>
    `
    const $multi = load(multiHtml)
    const multiPost = await extractPost($multi, $multi('.tgme_widget_message_wrap').get(0) ?? null, {
      channel: 'ExampleChannel',
      telegramHost: 'telegram.me',
      staticProxy: '/static/',
      reactionsEnabled: false,
    })
    const multi = normalizedContent(multiPost)
    const secondModal = multi.find('dialog#modal-100-1')

    expect(secondModal.find('.modal__slide')).toHaveLength(3)
    expect(secondModal.find('input.modal__radio[checked]').attr('id')).toBe('modal-100-1-slide-1')
    expect(secondModal.find('input.modal__radio[autofocus]').attr('id')).toBe('modal-100-1-slide-1')
    expect(secondModal.find('.modal__slide').eq(0).find('.modal__nav--prev').attr('for')).toBe('modal-100-1-slide-2')
    expect(secondModal.find('.modal__slide').eq(0).find('.modal__nav--next').attr('for')).toBe('modal-100-1-slide-1')
    expect(secondModal.find('.modal__slide').eq(2).find('.modal__nav--next').attr('for')).toBe('modal-100-1-slide-0')
    expect(secondModal.find('.modal__counter').eq(1).text()).toBe('2 / 3')

    const singleHtml = `
      <div class="tgme_widget_message_wrap">
        <div class="tgme_widget_message" data-post="ExampleChannel/101">
          <a class="tgme_widget_message_photo_wrap" style="width:800px;background-image:url('https://cdn-telegram.org/only.jpg')"><i style="padding-top:75%"></i></a>
          <div class="tgme_widget_message_text js-message_text">Single</div>
        </div>
      </div>
    `
    const $single = load(singleHtml)
    const singlePost = await extractPost($single, $single('.tgme_widget_message_wrap').get(0) ?? null, {
      channel: 'ExampleChannel',
      telegramHost: 'telegram.me',
      staticProxy: '/static/',
      reactionsEnabled: false,
    })
    const single = normalizedContent(singlePost)

    expect(single.find('dialog.modal')).toHaveLength(1)
    expect(single.find('.modal__radio')).toHaveLength(0)
    expect(single.find('.modal__nav')).toHaveLength(0)
    expect(single.find('.modal__counter')).toHaveLength(0)
  })
})

import { describe, expect, it } from 'vitest'
import { hasLeadContentImage, sanitizeContentHtml, sanitizeFeedHtml } from './sanitize'

describe('sanitizeContentHtml', () => {
  it('preserves allowed images, including images with the modal-img class', () => {
    const result = sanitizeContentHtml(`
      <p>
        <img src="ordinary.jpg" alt="Ordinary image" class="photo">
        <img src="modal.jpg" alt="Modal image" class="photo modal-img">
      </p>
    `)

    expect(result).toContain('src="ordinary.jpg"')
    expect(result).toContain('alt="Ordinary image"')
    expect(result).toContain('src="modal.jpg"')
    expect(result).toContain('class="photo modal-img"')
  })

  it('promotes lead media priority on detail views while keeping modal images lazy and low priority', () => {
    const result = sanitizeContentHtml(
      `
      <p>
        <img src="emoji.png" alt="" class="tg-emoji" loading="lazy">
        <img src="first.jpg" alt="First photo" loading="lazy">
        <dialog class="modal" popover="auto">
          <img src="first.jpg" alt="First photo" class="modal-img" loading="lazy" fetchpriority="low">
        </dialog>
        <img src="second.jpg" alt="Second photo" loading="lazy">
        <video src="clip.mp4" preload="none" loading="lazy" controls></video>
        <audio src="voice.ogg" preload="none" loading="lazy" controls></audio>
      </p>
      `,
      { isDetail: true, promoteLeadImage: true },
    )

    expect(result).toContain('<img src="first.jpg" alt="First photo" fetchpriority="high" />')
    expect(result).toContain('<img src="second.jpg" alt="Second photo" />')
    expect(result).not.toContain('src="second.jpg" alt="Second photo" fetchpriority="high"')
    expect(result).toContain('class="modal-img" loading="lazy" fetchpriority="low"')
    expect(result).toContain('<video src="clip.mp4" preload="metadata" controls></video>')
    expect(result).toContain('<audio src="voice.ogg" preload="metadata" controls></audio>')
  })

  it('promotes only the first lead image on feed views without changing media elements', () => {
    const result = sanitizeContentHtml(
      `
      <img src="lead.jpg" alt="Lead" loading="lazy">
      <video src="clip.mp4" preload="none" loading="lazy" controls></video>
      `,
      { promoteLeadImage: true },
    )

    expect(result).toContain('<img src="lead.jpg" alt="Lead" fetchpriority="high" />')
    expect(result).toContain('<video src="clip.mp4" preload="none" loading="lazy" controls></video>')
  })

  it('preserves 0-JS multi-image dialog radio attributes and strips the dialog from feeds', () => {
    const html = `
      <dialog class="modal" id="modal-1-0" popover="auto" aria-label="Image preview">
        <div class="modal__slide">
          <input type="radio" name="modal-1-0-slide" id="modal-1-0-slide-0" class="modal__radio" aria-label="Image 1 of 2" checked autofocus />
          <label for="modal-1-0-slide-1" class="modal__nav modal__nav--next"><span class="sr-only">Next image (2 of 2)</span><span aria-hidden="true">&#8250;</span></label>
          <div class="modal__surface"><img class="modal-img" src="a.jpg" alt="A" loading="lazy" fetchpriority="low" /></div>
        </div>
      </dialog>
    `

    const content = sanitizeContentHtml(html, { isDetail: true, promoteLeadImage: true })
    expect(content).toContain('name="modal-1-0-slide"')
    expect(content).toContain('checked')
    expect(content).toContain('autofocus')
    expect(content).toContain('for="modal-1-0-slide-1"')

    const feed = sanitizeFeedHtml(html)
    expect(feed).not.toContain('modal-1-0')
    expect(feed).not.toContain('modal__radio')
  })
})

describe('hasLeadContentImage', () => {
  it('ignores emoji and modal-img images when detecting lead content images', () => {
    expect(hasLeadContentImage('<p>Text only</p>')).toBe(false)
    expect(hasLeadContentImage('<img class="tg-emoji" src="e.png"><img class="modal-img" src="m.jpg">')).toBe(false)
    expect(hasLeadContentImage('<img class="tg-emoji" src="e.png"><img src="photo.jpg" alt="Photo">')).toBe(true)
  })
})

describe('sanitizeFeedHtml', () => {
  it('removes modal images while preserving other allowed content', () => {
    const result = sanitizeFeedHtml(`
      <p>
        <strong>Allowed text</strong>
        <img src="ordinary.jpg" alt="Ordinary image" class="photo">
        <img src="modal.jpg" alt="Modal image" class="photo modal-img">
      </p>
    `)

    expect(result).toContain('<strong>Allowed text</strong>')
    expect(result).toContain('src="ordinary.jpg"')
    expect(result).not.toContain('src="modal.jpg"')
    expect(result).not.toContain('modal-img')
  })
})

describe.each([
  ['sanitizeContentHtml', sanitizeContentHtml],
  ['sanitizeFeedHtml', sanitizeFeedHtml],
])('%s safety', (_name, sanitize) => {
  it('removes scripts and dangerous attributes', () => {
    const result = sanitize(`
      <p onclick="alert('click')">
        <strong>Allowed text</strong>
        <a href="javascript:alert('link')">Link</a>
        <img src="ordinary.jpg" onerror="alert('image')">
        <script>alert('script')</script>
      </p>
    `)

    expect(result).toContain('<strong>Allowed text</strong>')
    expect(result).toContain('src="ordinary.jpg"')
    expect(result).not.toContain('<script')
    expect(result).not.toContain('javascript:')
    expect(result).not.toContain('onclick=')
    expect(result).not.toContain('onerror=')
    expect(result).not.toContain('alert(\'script\')')
  })

  it('preserves the semantic sticker fallback', () => {
    const result = sanitize('<span class="sticker-fallback" role="img" aria-label="Sticker unavailable">Sticker unavailable</span>')

    expect(result).toBe('<span class="sticker-fallback" role="img" aria-label="Sticker unavailable">Sticker unavailable</span>')
  })
})

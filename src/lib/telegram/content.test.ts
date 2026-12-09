import { load } from 'cheerio'
import { describe, expect, it } from 'vitest'
import { sanitizeContentHtml, sanitizeFeedHtml } from '../sanitize'
import { modifyHTMLContent } from './content'

describe('telegram HTML content', () => {
  it('emits and preserves the stable code block hooks', async () => {
    const $ = load('<div class="message"><pre>def greet(name):<br>    return f"Hello {name}"</pre></div>')
    const content = $('.message')

    await modifyHTMLContent($, content)

    const html = content.html() ?? ''
    const pre = content.find('pre')
    const code = pre.children('code')

    expect(pre.hasClass('code')).toBe(true)
    expect(pre.attr('tabindex')).toBe('0')
    expect(pre.attr('role')).toBe('region')
    expect(pre.attr('aria-label')).toBe('python code')
    expect(code.hasClass('language-python')).toBe(true)
    expect(code.find('.token').length).toBeGreaterThan(0)
    expect(sanitizeContentHtml(html)).toContain('<pre class="code" tabindex="0" role="region" aria-label="python code"><code class="language-python">')
    expect(sanitizeFeedHtml(html)).toContain('<pre class="code" tabindex="0" role="region" aria-label="python code"><code class="language-python">')
    expect(sanitizeFeedHtml(html)).toContain('class="token keyword"')
  })

  it('wraps tables in a keyboard-scrollable region and adds column scopes', async () => {
    const $ = load('<div class="message"><table><thead><tr><th>Name</th><th>Value</th></tr></thead><tbody><tr><td>A</td><td>1</td></tr></tbody></table></div>')
    const content = $('.message')

    await modifyHTMLContent($, content)

    const sanitized = sanitizeContentHtml(content.html() ?? '')
    expect(sanitized).toContain('<div class="table-wrapper" tabindex="0" role="region" aria-label="Data table">')
    expect(sanitized).toContain('<th scope="col">Name</th>')
  })
})

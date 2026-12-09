import type { CheerioAPI } from 'cheerio'
import type { IndexedStaticProxyOptions, MessageSelection } from '../types'
import { escapeHtmlAttribute, getProxiedUrl, normalizeUrlAttribute } from '../url'
import { getImageLoadingAttribute, STYLE_URL_REGEX } from './utils'

export function getLinkPreview($: CheerioAPI, message: MessageSelection, options: IndexedStaticProxyOptions): string {
  const { staticProxy = '', index = 0 } = options
  const link = message.find('.tgme_widget_message_link_preview')
  if (!link.length) {
    return ''
  }

  const href = link.attr('href')
  const title = message.find('.link_preview_title').text() || message.find('.link_preview_site_name').text()
  const loadingAttr = getImageLoadingAttribute(index)
  const safeTitle = escapeHtmlAttribute(title || 'Link preview image')

  if (href) {
    link.attr('href', normalizeUrlAttribute(href))
  }

  link.attr('target', '_blank').attr('rel', 'noopener noreferrer')

  const image = message.find('.link_preview_image')
  const previewUrl = image.attr('style')?.match(STYLE_URL_REGEX)?.[1]

  if (previewUrl) {
    const imageSrc = getProxiedUrl(staticProxy, previewUrl)
    const hasPostPhoto = message.find('.tgme_widget_message_photo_wrap').length > 0
    const fetchPriorityAttr = index === 0 && !hasPostPhoto ? ' fetchpriority="high"' : ''
    image.replaceWith(
      `<img class="link_preview_image" alt="${safeTitle}" src="${imageSrc}" width="1200" height="630"${loadingAttr}${fetchPriorityAttr} />`,
    )
  }
  else {
    image.remove()
  }

  return $.html(link)
}

import type { CheerioAPI } from 'cheerio'
import type { MessageAssetOptions, MessageSelection } from '../types'
import { escapeHtmlAttribute, getProxiedUrl } from '../url'
import { getImageLoadingAttribute, inferImageDimensions, STYLE_URL_REGEX } from './utils'

export function getImages($: CheerioAPI, message: MessageSelection, options: MessageAssetOptions): string {
  const { staticProxy = '', id = '', index = 0, title = '' } = options
  const fragments: string[] = []
  const loadingAttr = getImageLoadingAttribute(index)
  const safeTitle = escapeHtmlAttribute(title || 'Image from post')
  const safeCloseLabel = 'Close image preview'
  const photoNodes = message.find('.tgme_widget_message_photo_wrap').toArray()
  const totalPhotos = photoNodes.length

  for (const [photoIndex, photoNode] of photoNodes.entries()) {
    const imageUrl = $(photoNode).attr('style')?.match(STYLE_URL_REGEX)?.[1]

    if (!imageUrl) {
      continue
    }

    const popoverId = `modal-${id}-${photoIndex}`
    const { width, height } = inferImageDimensions($, photoNode)
    const positionSuffix = totalPhotos > 1 ? ` (${photoIndex + 1} of ${totalPhotos})` : ''
    const safePreviewLabel = escapeHtmlAttribute(
      title ? `Open image preview: ${title}${positionSuffix}` : `Open image preview${positionSuffix}`,
    )
    const fetchPriorityAttr = index === 0 && photoIndex === 0 ? ' fetchpriority="high"' : ''
    const proxiedUrl = getProxiedUrl(staticProxy, imageUrl)

    fragments.push(`
      <button
        type="button"
        class="image-preview-button image-preview-wrap"
        popovertarget="${popoverId}"
        popovertargetaction="show"
        aria-label="${safePreviewLabel}"
      >
        <img src="${proxiedUrl}" alt="${safeTitle}" width="${width}" height="${height}"${loadingAttr}${fetchPriorityAttr} />
      </button>
      <dialog class="modal" id="${popoverId}" popover="auto" aria-label="Image preview">
        <button
          type="button"
          class="modal__backdrop"
          popovertarget="${popoverId}"
          popovertargetaction="hide"
          aria-label="${safeCloseLabel}"
        ></button>
        <button
          type="button"
          class="modal__close"
          popovertarget="${popoverId}"
          popovertargetaction="hide"
          aria-label="${safeCloseLabel}"
        >&times;</button>
        <div class="modal__surface">
          <img class="modal-img" src="${proxiedUrl}" alt="${safeTitle}" width="${width}" height="${height}" loading="lazy" fetchpriority="low" />
        </div>
      </dialog>
    `)
  }

  if (!fragments.length) {
    return ''
  }

  const layoutClass = fragments.length % 2 === 0 ? 'image-list-even' : 'image-list-odd'
  return `<div class="image-list-container ${layoutClass}">${fragments.join('')}</div>`
}

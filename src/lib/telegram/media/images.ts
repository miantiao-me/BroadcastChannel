import type { CheerioAPI } from 'cheerio'
import type { MessageAssetOptions, MessageSelection } from '../types'
import { escapeHtmlAttribute, getProxiedUrl } from '../url'
import { getImageLoadingAttribute, inferImageDimensions, STYLE_URL_REGEX } from './utils'

interface PhotoItem {
  proxiedUrl: string
  width: number
  height: number
}

function renderModalBody(
  photos: PhotoItem[],
  activeIndex: number,
  popoverId: string,
  safeTitle: string,
): string {
  const totalPhotos = photos.length

  if (totalPhotos === 1) {
    const photo = photos[0]!
    return `
        <div class="modal__surface">
          <img class="modal-img" src="${photo.proxiedUrl}" alt="${safeTitle}" width="${photo.width}" height="${photo.height}" loading="lazy" fetchpriority="low" />
        </div>
    `
  }

  const groupName = `${popoverId}-slide`
  // Keep switching inside the open auto popover with a radio group: a popovertarget button inside an open popover
  // treats the target as a nested child popover instead of replacing the current one, while native radios also support arrow keys.
  return photos.map((photo, slideIndex) => {
    const slideId = `${groupName}-${slideIndex}`
    const prevIndex = (slideIndex - 1 + totalPhotos) % totalPhotos
    const nextIndex = (slideIndex + 1) % totalPhotos
    const initialAttrs = slideIndex === activeIndex ? ' checked autofocus' : ''

    return `
        <div class="modal__slide">
          <input
            type="radio"
            name="${groupName}"
            id="${slideId}"
            class="modal__radio"
            aria-label="Image ${slideIndex + 1} of ${totalPhotos}"${initialAttrs}
          />
          <label
            for="${groupName}-${prevIndex}"
            class="modal__nav modal__nav--prev"
          ><span class="sr-only">Previous image (${prevIndex + 1} of ${totalPhotos})</span><span aria-hidden="true">&#8249;</span></label>
          <label
            for="${groupName}-${nextIndex}"
            class="modal__nav modal__nav--next"
          ><span class="sr-only">Next image (${nextIndex + 1} of ${totalPhotos})</span><span aria-hidden="true">&#8250;</span></label>
          <div class="modal__surface">
            <img class="modal-img" src="${photo.proxiedUrl}" alt="${safeTitle}" width="${photo.width}" height="${photo.height}" loading="lazy" fetchpriority="low" />
          </div>
          <span class="modal__counter" aria-hidden="true">${slideIndex + 1} / ${totalPhotos}</span>
        </div>
    `
  }).join('')
}

export function getImages($: CheerioAPI, message: MessageSelection, options: MessageAssetOptions): string {
  const { staticProxy = '', id = '', index = 0, title = '' } = options
  const loadingAttr = getImageLoadingAttribute(index)
  const safeTitle = escapeHtmlAttribute(title || 'Image from post')
  const safeCloseLabel = 'Close image preview'
  const photos: PhotoItem[] = []

  for (const photoNode of message.find('.tgme_widget_message_photo_wrap').toArray()) {
    const imageUrl = $(photoNode).attr('style')?.match(STYLE_URL_REGEX)?.[1]

    if (!imageUrl) {
      continue
    }

    const { width, height } = inferImageDimensions($, photoNode)
    photos.push({
      proxiedUrl: getProxiedUrl(staticProxy, imageUrl),
      width,
      height,
    })
  }

  if (!photos.length) {
    return ''
  }

  const totalPhotos = photos.length
  const fragments = photos.map((photo, photoIndex) => {
    const popoverId = `modal-${id}-${photoIndex}`
    const positionSuffix = totalPhotos > 1 ? ` (${photoIndex + 1} of ${totalPhotos})` : ''
    const safePreviewLabel = escapeHtmlAttribute(
      title ? `Open image preview: ${title}${positionSuffix}` : `Open image preview${positionSuffix}`,
    )
    const fetchPriorityAttr = index === 0 && photoIndex === 0 ? ' fetchpriority="high"' : ''

    return `
      <button
        type="button"
        class="image-preview-button image-preview-wrap"
        popovertarget="${popoverId}"
        popovertargetaction="show"
        aria-label="${safePreviewLabel}"
      >
        <img src="${photo.proxiedUrl}" alt="${safeTitle}" width="${photo.width}" height="${photo.height}"${loadingAttr}${fetchPriorityAttr} />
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
        ${renderModalBody(photos, photoIndex, popoverId, safeTitle)}
      </dialog>
    `
  })

  const layoutClass = fragments.length % 2 === 0 ? 'image-list-even' : 'image-list-odd'
  return `<div class="image-list-container ${layoutClass}">${fragments.join('')}</div>`
}

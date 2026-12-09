import type { CheerioAPI } from 'cheerio'
import type { IndexedStaticProxyOptions, MessageSelection } from '../types'
import { getProxiedUrl } from '../url'
import { inferImageDimensions, STYLE_URL_REGEX } from './utils'

function configureVideo(
  $: CheerioAPI,
  wrap: MessageSelection,
  staticProxy: string,
  index: number,
  fallbackDimensions: { width: number, height: number },
): string {
  const video = wrap.find('video')
  if (!video.length) {
    return ''
  }

  const videoSrc = video.attr('src')
  if (videoSrc) {
    video.attr('src', getProxiedUrl(staticProxy, videoSrc))
  }

  const thumbStyle = wrap.find('.tgme_widget_message_video_thumb, .tgme_widget_message_roundvideo_thumb').first().attr('style')
  const posterUrl = thumbStyle?.match(STYLE_URL_REGEX)?.[1]
  if (posterUrl && !video.attr('poster')) {
    video.attr('poster', getProxiedUrl(staticProxy, posterUrl))
  }

  const wrapNode = wrap.get(0)
  const { width, height } = wrapNode ? inferImageDimensions($, wrapNode, fallbackDimensions) : fallbackDimensions
  if (!video.attr('width')) {
    video.attr('width', String(width))
  }
  if (!video.attr('height')) {
    video.attr('height', String(height))
  }

  video
    .attr('controls', '')
    .attr('preload', index > 0 ? 'none' : 'metadata')
    .attr('playsinline', '')
    .attr('webkit-playsinline', '')

  if (index > 0) {
    video.attr('loading', 'lazy')
  }

  return $.html(video)
}

export function getVideo($: CheerioAPI, message: MessageSelection, options: IndexedStaticProxyOptions): string {
  const { staticProxy = '', index = 0 } = options
  const videoHtml = configureVideo(
    $,
    message.find('.tgme_widget_message_video_wrap'),
    staticProxy,
    index,
    { width: 1280, height: 720 },
  )
  const roundVideoHtml = configureVideo(
    $,
    message.find('.tgme_widget_message_roundvideo_wrap'),
    staticProxy,
    index,
    { width: 400, height: 400 },
  )

  return videoHtml + roundVideoHtml
}

export function getAudio($: CheerioAPI, message: MessageSelection, options: IndexedStaticProxyOptions): string {
  const { staticProxy = '', index = 0 } = options
  const audio = message.find('.tgme_widget_message_voice')
  if (!audio.length) {
    return ''
  }

  const audioSrc = audio.attr('src')
  if (audioSrc) {
    audio.attr('src', getProxiedUrl(staticProxy, audioSrc))
  }

  audio
    .attr('controls', '')
    .attr('preload', index > 0 ? 'none' : 'metadata')

  if (index > 0) {
    audio.attr('loading', 'lazy')
  }

  return $.html(audio)
}

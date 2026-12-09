import type { CheerioAPI } from 'cheerio'
import type { ChannelInfo, GetChannelInfoParams, Post } from '../../types'
import { modifyHTMLContent } from './content'
import { extractPost } from './parse'
import { loadChannelDocument } from './request'
import { normalizeUrlAttribute } from './url'

const CURSOR_REGEX = /^\d+$/

function getPaginationCursor($: CheerioAPI, attribute: 'data-before' | 'data-after'): string | undefined {
  const cursor = $(`a.tme_messages_more[${attribute}]`).first().attr(attribute)?.trim()
  return cursor && CURSOR_REGEX.test(cursor) ? cursor : undefined
}

export function extractPaginationCursors($: CheerioAPI): { beforeCursor?: string, afterCursor?: string } {
  return {
    beforeCursor: getPaginationCursor($, 'data-before'),
    afterCursor: getPaginationCursor($, 'data-after'),
  }
}

export function isRenderablePost(post: Post | null | undefined): post is Post {
  return Boolean(post?.id && post.type === 'text' && post.content)
}

export async function getChannelPost(id: string): Promise<Post | null> {
  const { $, channel, telegramHost, staticProxy, reactionsEnabled } = await loadChannelDocument({ id })
  const post = await extractPost($, null, { channel, telegramHost, staticProxy, reactionsEnabled })

  return isRenderablePost(post) ? post : null
}

export async function getChannelInfo(params: GetChannelInfoParams = {}): Promise<ChannelInfo> {
  const { before = '', after = '', q = '' } = params
  const { $, channel, telegramHost, staticProxy, reactionsEnabled } = await loadChannelDocument({ before, after, q })
  const postNodes = $('.tgme_channel_history .tgme_widget_message_wrap').toArray().reverse()
  const avatar = $('.tgme_page_photo_image img').attr('src')
  const { beforeCursor, afterCursor } = extractPaginationCursors($)
  const posts = (await Promise.all(
    postNodes.map((item, index) => extractPost($, item, { channel, telegramHost, staticProxy, index, reactionsEnabled })),
  ))
    .filter(isRenderablePost)

  const channelInfo: ChannelInfo = {
    posts,
    title: $('.tgme_channel_info_header_title').text(),
    description: $('.tgme_channel_info_description').text(),
    descriptionHTML: (await modifyHTMLContent($, $('.tgme_channel_info_description'), { telegramHost, staticProxy })).html(),
    avatar: avatar ? normalizeUrlAttribute(avatar) : avatar,
    beforeCursor,
    afterCursor,
  }

  return channelInfo
}

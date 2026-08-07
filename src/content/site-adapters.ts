export interface SiteAdapter {
  cardSelectors: string[];
  titleSelectors: string[];
  bodySelectors: string[];
}

export const SITE_ADAPTERS: Record<string, SiteAdapter> = {
  zhihu: {
    cardSelectors: ['.ContentItem', '.List-item', '.Card'],
    titleSelectors: ['.ContentItem-title', '.QuestionHeader-title'],
    bodySelectors: ['.RichContent-inner', '.RichText'],
  },
  bilibili: {
    cardSelectors: ['.bili-video-card', '.video-page-card-small', '.feed-card'],
    titleSelectors: ['.bili-video-card__info--tit', '.title', 'h1'],
    bodySelectors: ['.desc', '.video-desc'],
  },
  weibo: {
    cardSelectors: ['.Feed_wrap', '[class*="Feed_wrap"]', 'article'],
    titleSelectors: ['.head-info_time', '[class*="title"]'],
    bodySelectors: ['[class*="detail_wbtext"]', '[class*="content"]'],
  },
  xiaohongshu: {
    cardSelectors: ['.note-item', '.feeds-page .note-item', 'section'],
    titleSelectors: ['.title', '[class*="title"]'],
    bodySelectors: ['.desc', '[class*="content"]'],
  },
  baidu: {
    cardSelectors: ['.result', '.c-container', '[class*="result"]'],
    titleSelectors: ['h3.t', 'h3', '.c-title'],
    bodySelectors: ['.c-abstract', '.content-right_8Zs40'],
  },
  douban: {
    cardSelectors: ['.item', '.result', '.subject-item'],
    titleSelectors: ['.title', 'h2', 'h3'],
    bodySelectors: ['.intro', '.abstract', '.info'],
  },
  hupu: {
    cardSelectors: ['.bbs-sl-web-post', '.post-list-item', '[class*="post"]'],
    titleSelectors: ['.post-title', '[class*="title"]'],
    bodySelectors: ['.post-content', '[class*="content"]'],
  },
  douyin: {
    cardSelectors: ['[data-e2e="feed-item"]', '[data-e2e="search-card"]'],
    titleSelectors: ['[data-e2e="video-desc"]', '[class*="title"]'],
    bodySelectors: ['[data-e2e="video-desc"]', '[class*="desc"]'],
  },
};

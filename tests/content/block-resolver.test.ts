import { describe, expect, it } from 'vitest';
import { resolveBlock } from '../../src/content/block-resolver';
import { SITE_ADAPTERS } from '../../src/content/site-adapters';

function textNode(selector: string): Text {
  const node = document.querySelector(selector)?.firstChild;
  if (!(node instanceof Text)) throw new Error(`Missing text node for ${selector}`);
  return node;
}

describe('generic block resolution', () => {
  it('resolves a heading hit to its article card', () => {
    document.body.innerHTML = '<main><article id="card"><h2 id="hit">剧透标题</h2><p>摘要</p></article></main>';
    expect(resolveBlock(textNode('#hit'))?.id).toBe('card');
  });

  it('resolves a body hit to the containing paragraph', () => {
    document.body.innerHTML = '<main><article><p id="hit">正文里有剧透</p></article></main>';
    expect(resolveBlock(textNode('#hit'))?.id).toBe('hit');
  });

  it('never returns forbidden page or navigation containers', () => {
    document.body.innerHTML = '<nav id="nav"><span id="nav-hit">剧透</span></nav><main id="main">剧透</main>';
    expect(resolveBlock(textNode('#nav-hit'))).toBeNull();
    expect(resolveBlock(textNode('#main'))).toBeNull();
  });

  it('selects the smallest sibling block inside a broad adapter body wrapper', () => {
    document.body.innerHTML = '<article><div class="RichText" id="wrapper"><div id="hit-block"><span id="nested">剧透</span></div><div>其他正文</div></div></article>';
    expect(resolveBlock(textNode('#nested'), SITE_ADAPTERS.zhihu)?.id).toBe('hit-block');
  });

  it('rejects direct text in a broad multi-block adapter wrapper', () => {
    document.body.innerHTML = '<article><div class="RichText" id="wrapper">剧透<div>第一段</div><div>第二段</div></div></article>';
    expect(resolveBlock(textNode('#wrapper'), SITE_ADAPTERS.zhihu)).toBeNull();
  });
});

const fixtures = [
  ['zhihu', '<div class="ContentItem" id="card"><h2 class="ContentItem-title" id="hit">剧透</h2></div>'],
  ['bilibili', '<div class="bili-video-card" id="card"><h3 class="bili-video-card__info--tit" id="hit">剧透</h3></div>'],
  ['weibo', '<article class="Feed_wrap" id="card"><h3 class="head-info_time" id="hit">剧透</h3></article>'],
  ['xiaohongshu', '<section class="note-item" id="card"><a class="title" id="hit">剧透</a></section>'],
  ['baidu', '<div class="result" id="card"><h3 class="t" id="hit">剧透</h3></div>'],
  ['douban', '<div class="item" id="card"><div class="title" id="hit">剧透</div></div>'],
  ['hupu', '<div class="bbs-sl-web-post" id="card"><div class="post-title" id="hit">剧透</div></div>'],
  ['douyin', '<div data-e2e="feed-item" id="card"><div data-e2e="video-desc" id="hit">剧透</div></div>'],
] as const;

describe.each(fixtures)('%s adapter', (siteId, html) => {
  it('resolves a title hit to the site card boundary', () => {
    document.body.innerHTML = html;
    expect(resolveBlock(textNode('#hit'), SITE_ADAPTERS[siteId])?.id).toBe('card');
  });

  it('keeps a body hit scoped to its paragraph', () => {
    document.body.innerHTML = html;
    document.querySelector<HTMLElement>('#card')!.innerHTML = '<p id="body"><span id="body-hit">正文剧透</span></p>';
    expect(resolveBlock(textNode('#body-hit'), SITE_ADAPTERS[siteId])?.id).toBe('body');
  });
});

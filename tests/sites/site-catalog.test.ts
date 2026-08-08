import { describe, expect, it } from 'vitest';
import { createCustomSite, findSiteForUrl, PRESET_SITES, sitesShareOrigin } from '../../src/sites/site-catalog';

describe('preset site catalog', () => {
  it('contains the eight agreed Chinese content sites', () => {
    expect(PRESET_SITES.map((site) => site.id)).toEqual([
      'zhihu',
      'bilibili',
      'weibo',
      'xiaohongshu',
      'baidu',
      'douban',
      'hupu',
      'douyin',
    ]);
  });

  it('matches only an explicitly configured content hostname', () => {
    expect(findSiteForUrl('https://www.zhihu.com/question/1', PRESET_SITES)?.id).toBe('zhihu');
    expect(findSiteForUrl('https://passport.zhihu.com/login', PRESET_SITES)).toBeUndefined();
  });
});

describe('custom sites', () => {
  it('normalizes a domain or URL to exact-host HTTP and HTTPS patterns', () => {
    expect(createCustomSite('https://Example.com/path')).toMatchObject({
      id: 'custom-example-2e-com',
      label: 'example.com',
      originPatterns: ['https://example.com/*', 'http://example.com/*'],
      enabled: false,
    });
  });

  it('rejects browser URLs and invalid hostnames', () => {
    expect(() => createCustomSite('chrome://extensions')).toThrow('请输入有效的网站域名');
    expect(() => createCustomSite('not a host')).toThrow('请输入有效的网站域名');
  });

  it('detects a custom domain that duplicates a preset permission', () => {
    expect(sitesShareOrigin(createCustomSite('www.zhihu.com'), PRESET_SITES[0]!)).toBe(true);
    expect(sitesShareOrigin(createCustomSite('example.com'), PRESET_SITES[0]!)).toBe(false);
  });

  it('creates distinct ids for hostnames that share the same readable slug', () => {
    expect(createCustomSite('foo-bar.com').id).not.toBe(createCustomSite('foo.bar-com').id);
  });
});

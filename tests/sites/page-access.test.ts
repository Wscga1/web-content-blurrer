import { describe, expect, it } from 'vitest';
import { createEmptySnapshot } from '../../src/storage/rule-store';
import { normalizeExcludedHost, resolvePageAccess } from '../../src/sites/page-access';
import { PRESET_SITES } from '../../src/sites/site-catalog';

describe('page access', () => {
  it('normalizes an exact hostname from a domain or URL', () => {
    expect(normalizeExcludedHost(' MAIL.Example.com ')).toBe('mail.example.com');
    expect(normalizeExcludedHost('https://News.Example.com/path')).toBe('news.example.com');
    expect(normalizeExcludedHost('INTRANET')).toBe('intranet');
    expect(() => normalizeExcludedHost('not a host')).toThrow('请输入有效的网站域名');
  });

  it('only allows enabled sites in selected mode', () => {
    const snapshot = createEmptySnapshot();
    snapshot.enabledSites = [{ ...PRESET_SITES[0]!, enabled: true }];
    expect(resolvePageAccess('https://www.zhihu.com/question/1', snapshot)).toEqual({
      allowed: true,
      siteId: 'zhihu',
      adapterId: 'zhihu',
    });
    expect(resolvePageAccess('https://news.example.com/a', snapshot)).toEqual({ allowed: false });
  });

  it('reuses preset adapters and creates a stable site ID in all-sites mode', () => {
    const snapshot = { ...createEmptySnapshot(), accessMode: 'all' as const };
    expect(resolvePageAccess('https://www.zhihu.com/question/1', snapshot)).toEqual({
      allowed: true,
      siteId: 'zhihu',
      adapterId: 'zhihu',
    });
    expect(resolvePageAccess('https://news.example.com/a', snapshot)).toEqual({
      allowed: true,
      siteId: 'custom-news-2e-example-2e-com',
    });
    expect(resolvePageAccess('http://intranet/a', snapshot)).toEqual({
      allowed: true,
      siteId: 'custom-intranet',
    });
  });

  it('reuses a previously saved custom site id for backward compatibility', () => {
    const snapshot = { ...createEmptySnapshot(), accessMode: 'all' as const };
    snapshot.enabledSites = [{
      id: 'custom-news-example-com',
      label: 'news.example.com',
      originPatterns: ['https://news.example.com/*', 'http://news.example.com/*'],
      enabled: false,
    }];
    expect(resolvePageAccess('https://news.example.com/a', snapshot).siteId).toBe('custom-news-example-com');
  });

  it('excludes exact hostnames without excluding subdomains', () => {
    const snapshot = { ...createEmptySnapshot(), accessMode: 'all' as const, excludedHosts: ['mail.example.com'] };
    expect(resolvePageAccess('https://mail.example.com/a', snapshot)).toEqual({ allowed: false });
    expect(resolvePageAccess('https://sub.mail.example.com/a', snapshot).allowed).toBe(true);
  });

  it('rejects non-HTTP pages', () => {
    const snapshot = { ...createEmptySnapshot(), accessMode: 'all' as const };
    expect(resolvePageAccess('chrome://settings', snapshot)).toEqual({ allowed: false });
    expect(resolvePageAccess('file:///tmp/page.html', snapshot)).toEqual({ allowed: false });
    expect(resolvePageAccess('https://chromewebstore.google.com/detail/example', snapshot)).toEqual({ allowed: false });
    expect(resolvePageAccess('https://example.com/report.pdf', snapshot)).toEqual({ allowed: false });
  });
});

import { describe, expect, it } from 'vitest';
import { createEmptySnapshot } from '../../src/storage/rule-store';
import { getPopupSiteState, toggleAllModeHost } from '../../src/ui/popup-site-state';
import { PRESET_SITES } from '../../src/sites/site-catalog';

describe('popup site state', () => {
  it('reports ordinary and excluded hosts in all-sites mode', () => {
    const snapshot = { ...createEmptySnapshot(), accessMode: 'all' as const };
    expect(getPopupSiteState('https://news.example.com/a', snapshot)).toMatchObject({
      enabled: true,
      hostname: 'news.example.com',
      siteId: 'custom-news-2e-example-2e-com',
    });
    expect(getPopupSiteState('https://mail.example.com/a', { ...snapshot, excludedHosts: ['mail.example.com'] })).toMatchObject({
      enabled: false,
      hostname: 'mail.example.com',
    });
  });

  it('preserves selected-mode site enablement', () => {
    const snapshot = createEmptySnapshot();
    snapshot.enabledSites = [{ ...PRESET_SITES[0]!, enabled: true }];
    expect(getPopupSiteState('https://www.zhihu.com/a', snapshot)).toMatchObject({ enabled: true, siteId: 'zhihu' });
    expect(getPopupSiteState('https://news.example.com/a', snapshot)).toMatchObject({ enabled: false });
  });

  it('adds and removes one normalized exclusion without duplicates', () => {
    const snapshot = { ...createEmptySnapshot(), accessMode: 'all' as const };
    expect(toggleAllModeHost(snapshot, 'MAIL.EXAMPLE.COM', false).excludedHosts).toEqual(['mail.example.com']);
    const excluded = { ...snapshot, excludedHosts: ['mail.example.com', 'bank.example.com'] };
    expect(toggleAllModeHost(excluded, 'mail.example.com', true).excludedHosts).toEqual(['bank.example.com']);
  });

  it('marks Chrome Web Store and PDF pages unavailable', () => {
    const snapshot = { ...createEmptySnapshot(), accessMode: 'all' as const };
    expect(getPopupSiteState('https://chromewebstore.google.com/detail/example', snapshot)).toEqual({ available: false, enabled: false });
    expect(getPopupSiteState('https://example.com/report.pdf', snapshot)).toEqual({ available: false, enabled: false });
  });
});

import { describe, expect, it, vi } from 'vitest';
import { disableSite, enableSite, enableSites, registrationIdForSite } from '../../src/sites/site-permissions';
import type { EnabledSite } from '../../src/shared/types';

const site: EnabledSite = {
  id: 'zhihu',
  label: '知乎',
  originPatterns: ['https://www.zhihu.com/*'],
  adapterId: 'zhihu',
  enabled: false,
};

describe('site permission lifecycle', () => {
  it('requests exact origins and registers a document-start content script after approval', async () => {
    const requestOrigins = vi.fn(async () => true);
    const register = vi.fn(async () => undefined);
    expect(await enableSite(site, { requestOrigins, register })).toBe(true);
    expect(requestOrigins).toHaveBeenCalledWith(site.originPatterns);
    expect(register).toHaveBeenCalledWith({
      id: 'content-site-zhihu',
      matches: site.originPatterns,
      js: ['content.js'],
      css: ['content.css'],
      runAt: 'document_start',
      persistAcrossSessions: true,
    });
  });

  it('does not register when the user rejects host access', async () => {
    const register = vi.fn(async () => undefined);
    expect(await enableSite(site, { requestOrigins: async () => false, register })).toBe(false);
    expect(register).not.toHaveBeenCalled();
  });

  it('requests all onboarding origins in one user gesture before registering sites', async () => {
    const second = { ...site, id: 'weibo', originPatterns: ['https://weibo.com/*'] };
    const requestOrigins = vi.fn(async () => true);
    const register = vi.fn(async () => undefined);
    expect(await enableSites([site, second], { requestOrigins, register })).toBe(true);
    expect(requestOrigins).toHaveBeenCalledOnce();
    expect(requestOrigins).toHaveBeenCalledWith(['https://www.zhihu.com/*', 'https://weibo.com/*']);
    expect(register).toHaveBeenCalledTimes(2);
  });

  it('unregisters before removing host access', async () => {
    const calls: string[] = [];
    await disableSite(site, {
      unregister: async (ids) => void calls.push(`unregister:${ids.join(',')}`),
      removeOrigins: async (origins) => void calls.push(`remove:${origins.join(',')}`),
    });
    expect(calls).toEqual([
      'unregister:content-site-zhihu',
      'remove:https://www.zhihu.com/*',
    ]);
  });

  it('creates stable registration ids from arbitrary site ids', () => {
    expect(registrationIdForSite('custom-example.com')).toBe('content-site-custom-example-com');
  });
});

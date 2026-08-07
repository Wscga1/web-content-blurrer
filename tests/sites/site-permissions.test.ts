import { describe, expect, it, vi } from 'vitest';
import { disableSite, enableSite, enableSites, reconcileSites, registrationIdForSite } from '../../src/sites/site-permissions';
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

  it('rolls back newly granted access when registration fails', async () => {
    const removeOrigins = vi.fn(async () => true);
    await expect(enableSite(site, {
      requestOrigins: async () => true,
      register: async () => { throw new Error('registration failed'); },
      removeOrigins,
    })).rejects.toThrow('registration failed');
    expect(removeOrigins).toHaveBeenCalledWith(site.originPatterns);
  });

  it('reconciles onboarding choices instead of leaving old sites enabled', async () => {
    const old = { ...site, enabled: true };
    const next = { ...site, id: 'weibo', originPatterns: ['https://weibo.com/*'], enabled: true };
    const unregister = vi.fn(async () => undefined);
    const removeOrigins = vi.fn(async () => true);
    const register = vi.fn(async () => undefined);
    expect(await reconcileSites([old], [next], {
      requestOrigins: async () => true, register, unregister, removeOrigins,
    })).toBe(true);
    expect(register).toHaveBeenCalledWith(expect.objectContaining({ id: 'content-site-weibo' }));
    expect(unregister).toHaveBeenCalledWith(['content-site-zhihu']);
    expect(removeOrigins).toHaveBeenCalledWith(old.originPatterns);
  });

  it('rolls back newly registered sites when disabling the old registration fails', async () => {
    const next = { ...site, id: 'weibo', originPatterns: ['https://weibo.com/*'], enabled: true };
    let unregisterCalls = 0;
    const unregister = vi.fn(async () => {
      unregisterCalls += 1;
      if (unregisterCalls === 1) throw new Error('cannot unregister old site');
    });
    const removeOrigins = vi.fn(async () => true);
    await expect(reconcileSites([{ ...site, enabled: true }], [next], {
      requestOrigins: async () => true,
      register: async () => undefined,
      unregister,
      removeOrigins,
    })).rejects.toThrow('cannot unregister old site');
    expect(unregister).toHaveBeenLastCalledWith(['content-site-weibo']);
    expect(removeOrigins).toHaveBeenLastCalledWith(next.originPatterns);
  });

  it('does not revoke an origin still owned by another enabled site', async () => {
    const duplicate = { ...site, id: 'custom-zhihu', enabled: true };
    const removeOrigins = vi.fn(async () => true);
    await disableSite(site, { unregister: async () => undefined, removeOrigins }, [duplicate]);
    expect(removeOrigins).not.toHaveBeenCalled();
  });
});

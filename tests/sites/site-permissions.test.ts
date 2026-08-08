import { describe, expect, it, vi } from 'vitest';
import {
  ALL_SITE_ORIGINS,
  ALL_SITES_REGISTRATION_ID,
  disableSite,
  enableAllSites,
  enableSite,
  enableSites,
  reconcileSites,
  registrationForAllSites,
  registrationIdForSite,
  switchToSelectedSites,
} from '../../src/sites/site-permissions';
import type { EnabledSite } from '../../src/shared/types';

const site: EnabledSite = {
  id: 'zhihu',
  label: '知乎',
  originPatterns: ['https://www.zhihu.com/*'],
  adapterId: 'zhihu',
  enabled: false,
};

describe('site permission lifecycle', () => {
  it('builds one all-sites registration with exact HTTP and HTTPS exclusions', () => {
    expect(registrationForAllSites(['mail.example.com'])).toEqual({
      id: ALL_SITES_REGISTRATION_ID,
      matches: ALL_SITE_ORIGINS,
      excludeMatches: ['http://mail.example.com/*', 'https://mail.example.com/*'],
      js: ['content.js'],
      css: ['content.css'],
      runAt: 'document_start',
      persistAcrossSessions: true,
    });
  });

  it('requests broad access before registering all sites and removes selected registrations', async () => {
    const requestOrigins = vi.fn(async () => true);
    const register = vi.fn(async () => undefined);
    const unregister = vi.fn(async () => undefined);
    expect(await enableAllSites([], { requestOrigins, register, unregister }, [{ ...site, enabled: true }])).toBe(true);
    expect(requestOrigins).toHaveBeenCalledWith(ALL_SITE_ORIGINS);
    expect(register).toHaveBeenCalledWith(registrationForAllSites([]));
    expect(unregister).toHaveBeenCalledWith(['content-site-zhihu']);
  });

  it('does not register all sites after permission rejection', async () => {
    const register = vi.fn(async () => undefined);
    expect(await enableAllSites([], { requestOrigins: async () => false, register })).toBe(false);
    expect(register).not.toHaveBeenCalled();
  });

  it('rolls back broad access when all-sites registration fails', async () => {
    const removeOrigins = vi.fn(async () => true);
    await expect(enableAllSites([], {
      requestOrigins: async () => true,
      register: async () => { throw new Error('registration failed'); },
      removeOrigins,
    })).rejects.toThrow('registration failed');
    expect(removeOrigins).toHaveBeenCalledWith(ALL_SITE_ORIGINS);
  });

  it('reports when newly granted broad access cannot be rolled back', async () => {
    await expect(enableAllSites([], {
      requestOrigins: async () => true,
      register: async () => { throw new Error('registration failed'); },
      removeOrigins: async () => false,
    })).rejects.toThrow('无法撤销刚授予的所有网站权限');
  });

  it('keeps previously granted broad access when an exclusion update fails', async () => {
    const removeOrigins = vi.fn(async () => true);
    await expect(enableAllSites(['mail.example.com'], {
      hasOrigins: async () => true,
      requestOrigins: async () => true,
      register: async () => { throw new Error('update failed'); },
      removeOrigins,
    })).rejects.toThrow('update failed');
    expect(removeOrigins).not.toHaveBeenCalled();
  });

  it('only rolls back the newly granted protocol after a partial prior grant', async () => {
    const removeOrigins = vi.fn(async () => true);
    let requested = false;
    await expect(enableAllSites([], {
      hasOrigins: async (origins) => requested || origins[0] === 'https://*/*',
      requestOrigins: async () => { requested = true; return true; },
      register: async () => { throw new Error('registration failed'); },
      removeOrigins,
    })).rejects.toThrow('registration failed');
    expect(removeOrigins).toHaveBeenCalledWith(['http://*/*']);
  });

  it('switches back to selected access without restoring broad access after rejection', async () => {
    const unregister = vi.fn(async () => undefined);
    const removeOrigins = vi.fn(async () => true);
    const register = vi.fn(async () => undefined);
    expect(await switchToSelectedSites([{ ...site, enabled: true }], {
      requestOrigins: async () => false,
      register,
      unregister,
      removeOrigins,
    })).toBe(false);
    expect(unregister).toHaveBeenCalledWith([ALL_SITES_REGISTRATION_ID]);
    expect(removeOrigins).toHaveBeenCalledWith(ALL_SITE_ORIGINS);
    expect(register).not.toHaveBeenCalled();
  });

  it('allows switching to an empty selected mode', async () => {
    const requestOrigins = vi.fn(async () => true);
    expect(await switchToSelectedSites([], {
      requestOrigins,
      register: async () => undefined,
      unregister: async () => undefined,
      removeOrigins: async () => true,
    })).toBe(true);
    expect(requestOrigins).not.toHaveBeenCalled();
  });

  it('switches to selected when broad access was already revoked externally', async () => {
    const removeOrigins = vi.fn(async () => true);
    expect(await switchToSelectedSites([], {
      hasOrigins: async () => false,
      requestOrigins: async () => true,
      register: async () => undefined,
      unregister: async () => undefined,
      removeOrigins,
    })).toBe(true);
    expect(removeOrigins).not.toHaveBeenCalled();
  });

  it('keeps all mode when broad permission cannot be removed', async () => {
    const unregister = vi.fn(async () => undefined);
    await expect(switchToSelectedSites([], {
      requestOrigins: async () => true,
      register: async () => undefined,
      unregister,
      removeOrigins: async () => false,
    })).rejects.toThrow('无法撤销所有网站权限');
    expect(unregister).not.toHaveBeenCalled();
  });

  it('returns a disabled selected state when site registration fails after broad access removal', async () => {
    expect(await switchToSelectedSites([{ ...site, enabled: true }], {
      requestOrigins: async () => true,
      register: async () => { throw new Error('registration failed'); },
      unregister: async () => undefined,
      removeOrigins: async () => true,
    })).toBe(false);
  });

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
      register: async () => undefined,
      unregister: async (ids) => void calls.push(`unregister:${ids.join(',')}`),
      removeOrigins: async (origins) => {
        calls.push(`remove:${origins.join(',')}`);
        return true;
      },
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

  it('preserves a custom site protocol that was granted before registration failed', async () => {
    const custom = { ...site, originPatterns: ['https://example.com/*', 'http://example.com/*'] };
    const removeOrigins = vi.fn(async () => true);
    let requested = false;
    await expect(enableSite(custom, {
      hasOrigins: async (origins) => requested || origins[0] === 'https://example.com/*',
      requestOrigins: async () => { requested = true; return true; },
      register: async () => { throw new Error('registration failed'); },
      removeOrigins,
    })).rejects.toThrow('registration failed');
    expect(removeOrigins).toHaveBeenCalledWith(['http://example.com/*']);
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

  it('restores old registrations when Chrome refuses to remove obsolete origins', async () => {
    const old = { ...site, enabled: true };
    const register = vi.fn(async () => undefined);
    await expect(reconcileSites([old], [], {
      requestOrigins: async () => true,
      register,
      unregister: async () => undefined,
      removeOrigins: async () => false,
    })).rejects.toThrow('无法撤销已关闭网站的权限');
    expect(register).toHaveBeenCalledWith(expect.objectContaining({ id: 'content-site-zhihu' }));
  });

  it('does not revoke an origin still owned by another enabled site', async () => {
    const duplicate = { ...site, id: 'custom-zhihu', enabled: true };
    const removeOrigins = vi.fn(async () => true);
    await disableSite(site, { register: async () => undefined, unregister: async () => undefined, removeOrigins }, [duplicate]);
    expect(removeOrigins).not.toHaveBeenCalled();
  });

  it('restores a site registration when Chrome refuses to remove its permission', async () => {
    const register = vi.fn(async () => undefined);
    await expect(disableSite(site, {
      register,
      unregister: async () => undefined,
      removeOrigins: async () => false,
    })).rejects.toThrow('无法撤销该网站权限');
    expect(register).toHaveBeenCalledWith(expect.objectContaining({ id: 'content-site-zhihu' }));
  });
});

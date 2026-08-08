import type { EnabledSite } from '../shared/types';

export interface ContentRegistration {
  id: string;
  matches: string[];
  excludeMatches?: string[];
  js: string[];
  css: string[];
  runAt: 'document_start';
  persistAcrossSessions: true;
}

export const ALL_SITE_ORIGINS = ['http://*/*', 'https://*/*'];
export const ALL_SITES_REGISTRATION_ID = 'content-all-sites';

export interface EnableSiteDependencies {
  hasOrigins?(origins: string[]): Promise<boolean>;
  requestOrigins(origins: string[]): Promise<boolean>;
  register(registration: ContentRegistration): Promise<void>;
  unregister?(ids: string[]): Promise<void>;
  removeOrigins?(origins: string[]): Promise<boolean>;
}

export interface DisableSiteDependencies {
  hasOrigins?(origins: string[]): Promise<boolean>;
  register(registration: ContentRegistration): Promise<void>;
  unregister(ids: string[]): Promise<void>;
  removeOrigins(origins: string[]): Promise<boolean>;
}

async function removeGrantedOrigins(
  origins: string[],
  dependencies: Pick<DisableSiteDependencies, 'hasOrigins' | 'removeOrigins'>,
): Promise<boolean> {
  let removable = origins;
  if (dependencies.hasOrigins) {
    const checks = await Promise.all(origins.map((origin) => dependencies.hasOrigins!([origin])));
    removable = origins.filter((_origin, index) => checks[index]);
  }
  return removable.length === 0 || dependencies.removeOrigins(removable);
}

async function grantedOriginsBeforeRequest(
  origins: string[],
  dependencies: Pick<EnableSiteDependencies, 'hasOrigins'>,
): Promise<Set<string>> {
  if (!dependencies.hasOrigins) return new Set();
  const checks = await Promise.all(origins.map((origin) => dependencies.hasOrigins!([origin])));
  return new Set(origins.filter((_origin, index) => checks[index]));
}

export function registrationIdForSite(siteId: string): string {
  return `content-site-${siteId.toLowerCase().replace(/[^a-z0-9-]+/gu, '-')}`;
}

export function registrationForSite(site: EnabledSite): ContentRegistration {
  return {
    id: registrationIdForSite(site.id),
    matches: site.originPatterns,
    js: ['content.js'],
    css: ['content.css'],
    runAt: 'document_start',
    persistAcrossSessions: true,
  };
}

export function registrationForAllSites(excludedHosts: string[]): ContentRegistration {
  const hosts = [...new Set(excludedHosts.map((host) => host.trim().toLowerCase()).filter(Boolean))];
  return {
    id: ALL_SITES_REGISTRATION_ID,
    matches: ALL_SITE_ORIGINS,
    excludeMatches: hosts.flatMap((host) => [`http://${host}/*`, `https://${host}/*`]),
    js: ['content.js'],
    css: ['content.css'],
    runAt: 'document_start',
    persistAcrossSessions: true,
  };
}

export async function enableAllSites(
  excludedHosts: string[],
  dependencies: EnableSiteDependencies,
  selectedSites: EnabledSite[] = [],
): Promise<boolean> {
  const previouslyGranted = await grantedOriginsBeforeRequest(ALL_SITE_ORIGINS, dependencies);
  if (!(await dependencies.requestOrigins(ALL_SITE_ORIGINS))) return false;
  let registered = false;
  try {
    await dependencies.register(registrationForAllSites(excludedHosts));
    registered = true;
    const selectedIds = selectedSites.filter((site) => site.enabled).map((site) => registrationIdForSite(site.id));
    if (selectedIds.length) await dependencies.unregister?.(selectedIds);
    return true;
  } catch (error) {
    if (registered) await dependencies.unregister?.([ALL_SITES_REGISTRATION_ID]).catch(() => undefined);
    const newlyGranted = ALL_SITE_ORIGINS.filter((origin) => !previouslyGranted.has(origin));
    if (newlyGranted.length && dependencies.removeOrigins) {
      const removed = await removeGrantedOrigins(newlyGranted, dependencies as DisableSiteDependencies);
      if (!removed) throw new Error('全站脚本注册失败，且无法撤销刚授予的所有网站权限。');
    }
    throw error;
  }
}

export async function switchToSelectedSites(
  sites: EnabledSite[],
  dependencies: EnableSiteDependencies & DisableSiteDependencies,
): Promise<boolean> {
  const removed = await removeGrantedOrigins(ALL_SITE_ORIGINS, dependencies);
  if (!removed) throw new Error('无法撤销所有网站权限，请在 Chrome 扩展设置中重试。');
  try {
    await dependencies.unregister([ALL_SITES_REGISTRATION_ID]);
    return await enableSites(sites.filter((site) => site.enabled), dependencies);
  } catch {
    return false;
  }
}

export async function enableSite(site: EnabledSite, dependencies: EnableSiteDependencies): Promise<boolean> {
  const previouslyGranted = await grantedOriginsBeforeRequest(site.originPatterns, dependencies);
  const granted = await dependencies.requestOrigins(site.originPatterns);
  if (!granted) return false;
  try {
    await dependencies.register(registrationForSite(site));
  } catch (error) {
    const newlyGranted = site.originPatterns.filter((origin) => !previouslyGranted.has(origin));
    if (newlyGranted.length && dependencies.removeOrigins) {
      const removed = await removeGrantedOrigins(newlyGranted, dependencies as DisableSiteDependencies);
      if (!removed) throw new Error('内容脚本注册失败，且无法撤销刚授予的网站权限。');
    }
    throw error;
  }
  return true;
}

export async function enableSites(sites: EnabledSite[], dependencies: EnableSiteDependencies): Promise<boolean> {
  const origins = [...new Set(sites.flatMap((site) => site.originPatterns))];
  if (origins.length === 0) return true;
  const previouslyGranted = new Set<string>();
  if (dependencies.hasOrigins) {
    const checks = await Promise.all(origins.map((origin) => dependencies.hasOrigins!([origin])));
    origins.forEach((origin, index) => { if (checks[index]) previouslyGranted.add(origin); });
  }
  const granted = await dependencies.requestOrigins(origins);
  if (!granted) return false;
  const registered: EnabledSite[] = [];
  try {
    for (const site of sites) {
      await dependencies.register(registrationForSite(site));
      registered.push(site);
    }
  } catch (error) {
    if (registered.length) await dependencies.unregister?.(registered.map((item) => registrationIdForSite(item.id)));
    const newlyGranted = origins.filter((origin) => !previouslyGranted.has(origin));
    if (newlyGranted.length && dependencies.removeOrigins) {
      const removed = await removeGrantedOrigins(newlyGranted, dependencies as DisableSiteDependencies);
      if (!removed) throw new Error('网站注册失败，且无法撤销刚授予的权限。');
    }
    throw error;
  }
  return true;
}

export async function reconcileSites(
  currentSites: EnabledSite[],
  desiredSites: EnabledSite[],
  dependencies: EnableSiteDependencies & DisableSiteDependencies,
): Promise<boolean> {
  const current = currentSites.filter((site) => site.enabled);
  const desired = desiredSites.filter((site) => site.enabled);
  const currentIds = new Set(current.map((site) => site.id));
  const desiredIds = new Set(desired.map((site) => site.id));
  const toEnable = desired.filter((site) => !currentIds.has(site.id));
  const toDisable = current.filter((site) => !desiredIds.has(site.id));
  const currentOrigins = new Set(current.flatMap((site) => site.originPatterns));
  const desiredOrigins = new Set(desired.flatMap((site) => site.originPatterns));
  const newlyRequiredOrigins = [...desiredOrigins].filter((origin) => !currentOrigins.has(origin));
  const obsoleteOrigins = [...currentOrigins].filter((origin) => !desiredOrigins.has(origin));
  const previouslyGranted = new Set<string>();
  if (dependencies.hasOrigins) {
    const checks = await Promise.all(newlyRequiredOrigins.map((origin) => dependencies.hasOrigins!([origin])));
    newlyRequiredOrigins.forEach((origin, index) => { if (checks[index]) previouslyGranted.add(origin); });
  }

  if (newlyRequiredOrigins.length && !(await dependencies.requestOrigins(newlyRequiredOrigins))) return false;
  const registered: EnabledSite[] = [];
  let oldRegistrationsRemoved = false;
  try {
    for (const site of toEnable) {
      await dependencies.register(registrationForSite(site));
      registered.push(site);
    }
    if (toDisable.length) {
      await dependencies.unregister(toDisable.map((site) => registrationIdForSite(site.id)));
      oldRegistrationsRemoved = true;
    }
    if (obsoleteOrigins.length && !(await removeGrantedOrigins(obsoleteOrigins, dependencies))) {
      throw new Error('无法撤销已关闭网站的权限。');
    }
    return true;
  } catch (error) {
    if (oldRegistrationsRemoved) {
      for (const site of toDisable) await dependencies.register(registrationForSite(site)).catch(() => undefined);
    }
    if (registered.length) await dependencies.unregister(registered.map((site) => registrationIdForSite(site.id))).catch(() => undefined);
    const rollbackOrigins = newlyRequiredOrigins.filter((origin) => !previouslyGranted.has(origin));
    if (rollbackOrigins.length) {
      const removed = await removeGrantedOrigins(rollbackOrigins, dependencies).catch(() => false);
      if (!removed) throw new Error('网站更新失败，且无法撤销刚授予的权限。');
    }
    throw error;
  }
}

export async function disableSite(
  site: EnabledSite,
  dependencies: DisableSiteDependencies,
  remainingEnabledSites: EnabledSite[] = [],
): Promise<void> {
  await dependencies.unregister([registrationIdForSite(site.id)]);
  const retainedOrigins = new Set(remainingEnabledSites.filter((item) => item.enabled).flatMap((item) => item.originPatterns));
  const removableOrigins = site.originPatterns.filter((origin) => !retainedOrigins.has(origin));
  if (removableOrigins.length && !(await removeGrantedOrigins(removableOrigins, dependencies))) {
    await dependencies.register(registrationForSite(site)).catch(() => undefined);
    throw new Error('无法撤销该网站权限。');
  }
}

export const chromeSitePermissions = {
  hasOrigins(origins: string[]) {
    return chrome.permissions.contains({ origins });
  },
  async requestOrigins(origins: string[]) {
    if (await chrome.permissions.contains({ origins })) return true;
    return chrome.permissions.request({ origins });
  },
  async register(registration: ContentRegistration) {
    const [existing] = await chrome.scripting.getRegisteredContentScripts({ ids: [registration.id] });
    if (existing) await chrome.scripting.updateContentScripts([registration as chrome.scripting.RegisteredContentScript]);
    else await chrome.scripting.registerContentScripts([registration as chrome.scripting.RegisteredContentScript]);
  },
  unregister(ids: string[]) {
    return chrome.scripting.unregisterContentScripts({ ids });
  },
  removeOrigins(origins: string[]) {
    return chrome.permissions.remove({ origins });
  },
};

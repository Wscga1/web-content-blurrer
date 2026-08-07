import type { EnabledSite } from '../shared/types';

export interface ContentRegistration {
  id: string;
  matches: string[];
  js: string[];
  css: string[];
  runAt: 'document_start';
  persistAcrossSessions: true;
}

export interface EnableSiteDependencies {
  requestOrigins(origins: string[]): Promise<boolean>;
  register(registration: ContentRegistration): Promise<void>;
  unregister?(ids: string[]): Promise<void>;
  removeOrigins?(origins: string[]): Promise<unknown>;
}

export interface DisableSiteDependencies {
  unregister(ids: string[]): Promise<void>;
  removeOrigins(origins: string[]): Promise<unknown>;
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

export async function enableSite(site: EnabledSite, dependencies: EnableSiteDependencies): Promise<boolean> {
  const granted = await dependencies.requestOrigins(site.originPatterns);
  if (!granted) return false;
  try {
    await dependencies.register(registrationForSite(site));
  } catch (error) {
    await dependencies.removeOrigins?.(site.originPatterns);
    throw error;
  }
  return true;
}

export async function enableSites(sites: EnabledSite[], dependencies: EnableSiteDependencies): Promise<boolean> {
  const origins = [...new Set(sites.flatMap((site) => site.originPatterns))];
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
    await dependencies.removeOrigins?.(origins);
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
    if (obsoleteOrigins.length) await dependencies.removeOrigins(obsoleteOrigins);
    return true;
  } catch (error) {
    if (oldRegistrationsRemoved) {
      for (const site of toDisable) await dependencies.register(registrationForSite(site)).catch(() => undefined);
    }
    if (registered.length) await dependencies.unregister(registered.map((site) => registrationIdForSite(site.id))).catch(() => undefined);
    if (newlyRequiredOrigins.length) await dependencies.removeOrigins(newlyRequiredOrigins).catch(() => undefined);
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
  if (removableOrigins.length) await dependencies.removeOrigins(removableOrigins);
}

export const chromeSitePermissions = {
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

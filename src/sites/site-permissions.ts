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
  const currentIds = new Set(currentSites.filter((site) => site.enabled).map((site) => site.id));
  const desiredIds = new Set(desiredSites.filter((site) => site.enabled).map((site) => site.id));
  const toEnable = desiredSites.filter((site) => site.enabled && !currentIds.has(site.id));
  const toDisable = currentSites.filter((site) => site.enabled && !desiredIds.has(site.id));

  if (toEnable.length && !(await enableSites(toEnable, dependencies))) return false;
  for (const site of toDisable) await disableSite(site, dependencies);
  return true;
}

export async function disableSite(site: EnabledSite, dependencies: DisableSiteDependencies): Promise<void> {
  await dependencies.unregister([registrationIdForSite(site.id)]);
  await dependencies.removeOrigins(site.originPatterns);
}

export const chromeSitePermissions = {
  requestOrigins(origins: string[]) {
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

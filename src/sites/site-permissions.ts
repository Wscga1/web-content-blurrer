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
  await dependencies.register(registrationForSite(site));
  return true;
}

export async function enableSites(sites: EnabledSite[], dependencies: EnableSiteDependencies): Promise<boolean> {
  const origins = [...new Set(sites.flatMap((site) => site.originPatterns))];
  const granted = await dependencies.requestOrigins(origins);
  if (!granted) return false;
  for (const site of sites) await dependencies.register(registrationForSite(site));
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

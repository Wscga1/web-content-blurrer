import type { RuleSnapshot } from '../shared/types';
import { findSiteForUrl, normalizeHostnameInput, PRESET_SITES, siteIdForHostname } from './site-catalog';

export interface PageAccess {
  allowed: boolean;
  siteId?: string;
  adapterId?: string;
}

export function normalizeExcludedHost(input: string): string {
  return normalizeHostnameInput(input);
}

export function isSupportedPageUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (parsed.hostname === 'chromewebstore.google.com') return false;
    if (parsed.hostname === 'chrome.google.com' && parsed.pathname.startsWith('/webstore')) return false;
    return !parsed.pathname.toLowerCase().endsWith('.pdf');
  } catch {
    return false;
  }
}

export function resolvePageAccess(url: string, snapshot: RuleSnapshot): PageAccess {
  if (!isSupportedPageUrl(url)) return { allowed: false };
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { allowed: false };
  }

  if (snapshot.accessMode === 'selected') {
    const site = findSiteForUrl(url, snapshot.enabledSites.filter((candidate) => candidate.enabled));
    return site ? { allowed: true, siteId: site.id, adapterId: site.adapterId } : { allowed: false };
  }

  const hostname = parsed.hostname.toLowerCase();
  if (snapshot.excludedHosts.includes(hostname)) return { allowed: false };

  const known = findSiteForUrl(url, snapshot.enabledSites) ?? findSiteForUrl(url, PRESET_SITES);
  if (known) return { allowed: true, siteId: known.id, adapterId: known.adapterId };

  return { allowed: true, siteId: siteIdForHostname(hostname) };
}

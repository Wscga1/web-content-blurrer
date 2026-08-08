import type { RuleSnapshot } from '../shared/types';
import { siteIdForHostname } from '../sites/site-catalog';
import { isSupportedPageUrl, normalizeExcludedHost, resolvePageAccess } from '../sites/page-access';

export interface PopupSiteState {
  available: boolean;
  enabled: boolean;
  hostname?: string;
  siteId?: string;
  adapterId?: string;
}

export interface SiteAccessUpdate {
  accessMode: 'all';
  excludedHosts: string[];
}

export function getPopupSiteState(url: string, snapshot: RuleSnapshot): PopupSiteState {
  if (!isSupportedPageUrl(url)) return { available: false, enabled: false };
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { available: false, enabled: false };
  }
  const access = resolvePageAccess(url, snapshot);
  return {
    available: true,
    enabled: access.allowed,
    hostname: parsed.hostname.toLowerCase(),
    siteId: access.siteId ?? siteIdForHostname(parsed.hostname),
    ...(access.adapterId ? { adapterId: access.adapterId } : {}),
  };
}

export function toggleAllModeHost(snapshot: RuleSnapshot, hostname: string, enabled: boolean): SiteAccessUpdate {
  const normalized = normalizeExcludedHost(hostname);
  const excludedHosts = snapshot.excludedHosts.filter((host) => host !== normalized);
  if (!enabled) excludedHosts.push(normalized);
  return { accessMode: 'all', excludedHosts: [...new Set(excludedHosts)] };
}

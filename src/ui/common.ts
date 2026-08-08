import { PRESET_SITES } from '../sites/site-catalog';
import type { EnabledSite, RuleSnapshot } from '../shared/types';
import { isSupportedPageUrl } from '../sites/page-access';

export function mergedSites(snapshot: RuleSnapshot): EnabledSite[] {
  const saved = new Map(snapshot.enabledSites.map((site) => [site.id, site]));
  const presets = PRESET_SITES.map((site) => saved.get(site.id) ?? structuredClone(site));
  const custom = snapshot.enabledSites.filter((site) => !PRESET_SITES.some((preset) => preset.id === site.id));
  return [...presets, ...custom];
}

export function showNotice(element: HTMLElement, message: string, timeout = 0): void {
  element.textContent = message;
  element.classList.add('show');
  if (timeout) window.setTimeout(() => element.classList.remove('show'), timeout);
}

export function isSupportedUrl(url?: string): url is string {
  return Boolean(url && isSupportedPageUrl(url));
}

export function siteOption(site: EnabledSite, checked: boolean): HTMLLabelElement {
  const label = document.createElement('label');
  label.className = 'site-option';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.value = site.id;
  input.checked = checked;
  const icon = document.createElement('span');
  icon.className = 'site-icon';
  icon.textContent = site.label.slice(0, 1);
  const text = document.createElement('span');
  text.textContent = site.label;
  label.append(input, icon, text);
  return label;
}

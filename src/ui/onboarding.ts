import { createCustomSite, PRESET_SITES, sitesShareOrigin } from '../sites/site-catalog';
import { chromeSitePermissions, enableAllSites, reconcileSites, switchToSelectedSites } from '../sites/site-permissions';
import { createRuleStore } from '../storage/rule-store';
import type { EnabledSite, SiteAccessMode } from '../shared/types';
import { mergedSites, showNotice, siteOption } from './common';
import { buildKeywordRule } from './rule-form';
import { setAccessModeVisibility } from './access-mode-view';
import { normalizeExcludedHost } from '../sites/page-access';
import { renderExcludedHost } from './access-mode-view';

const store = createRuleStore();
const siteContainer = document.querySelector<HTMLElement>('#preset-sites')!;
const notice = document.querySelector<HTMLElement>('#onboarding-notice')!;
const next = document.querySelector<HTMLButtonElement>('#next')!;
const back = document.querySelector<HTMLButtonElement>('#back')!;
let sites: EnabledSite[] = structuredClone(PRESET_SITES);
let originalSites: EnabledSite[] = [];
let accessMode: SiteAccessMode = 'selected';
let originalMode: SiteAccessMode = 'selected';
let excludedHosts: string[] = [];
let step = 1;

function renderSites(): void {
  siteContainer.replaceChildren(...sites.map((site) => siteOption(site, site.enabled)));
}

function renderStep(): void {
  document.querySelectorAll<HTMLElement>('.step-panel').forEach((panel) => { panel.hidden = panel.dataset.step !== String(step); });
  document.querySelectorAll<HTMLElement>('.step-dot').forEach((dot, index) => dot.classList.toggle('active', index < step));
  back.hidden = step === 1;
  next.textContent = step === 1 ? '授权并继续' : step === 2 ? '保存并体验' : '完成设置';
}

function renderExcludedHosts(): void {
  const container = document.querySelector<HTMLElement>('#onboarding-excluded-list')!;
  container.replaceChildren(...excludedHosts.map((host) => renderExcludedHost(host, () => {
    excludedHosts = excludedHosts.filter((candidate) => candidate !== host);
    renderExcludedHosts();
  })));
}

document.querySelectorAll<HTMLInputElement>('input[name="access-mode"]').forEach((input) => input.addEventListener('change', () => {
  if (!input.checked) return;
  accessMode = input.value as SiteAccessMode;
  setAccessModeVisibility(document, accessMode);
}));

document.querySelector('#add-domain')?.addEventListener('click', () => {
  const input = document.querySelector<HTMLInputElement>('#custom-domain')!;
  try {
    const custom = { ...createCustomSite(input.value), enabled: true };
    if (sites.some((site) => sitesShareOrigin(site, custom))) throw new Error('该域名已经在网站列表中。');
    sites.push(custom);
    input.value = '';
    renderSites();
  } catch (error) {
    showNotice(notice, error instanceof Error ? error.message : '无法添加域名。');
  }
});

document.querySelector('#onboarding-add-excluded')?.addEventListener('click', () => {
  const input = document.querySelector<HTMLInputElement>('#onboarding-excluded-domain')!;
  try {
    const hostname = normalizeExcludedHost(input.value);
    if (!excludedHosts.includes(hostname)) excludedHosts.push(hostname);
    input.value = '';
    renderExcludedHosts();
  } catch (error) {
    showNotice(notice, error instanceof Error ? error.message : '无法添加排除网站。');
  }
});

siteContainer.addEventListener('change', (event) => {
  const input = event.target instanceof HTMLInputElement ? event.target : null;
  if (!input) return;
  sites = sites.map((site) => site.id === input.value ? { ...site, enabled: input.checked } : site);
});

back.addEventListener('click', () => { step = Math.max(1, step - 1); renderStep(); });
next.addEventListener('click', async () => {
  next.disabled = true;
  try {
    if (step === 1) {
      if (accessMode === 'selected') {
        const selected = sites.filter((site) => site.enabled);
        if (selected.length === 0) throw new Error('至少选择一个网站。');
        const granted = originalMode === 'all'
          ? await switchToSelectedSites(sites, chromeSitePermissions)
          : await reconcileSites(originalSites, sites, chromeSitePermissions);
        if (originalMode === 'all') {
          await store.setSiteAccess('selected', excludedHosts);
          if (!granted) {
            sites = sites.map((site) => ({ ...site, enabled: false }));
            await store.setEnabledSites(sites);
            renderSites();
          }
        }
        if (!granted) throw new Error('未获得网站权限，请重新授权。');
      } else {
        const granted = await enableAllSites(excludedHosts, chromeSitePermissions, originalSites);
        if (!granted) throw new Error('未获得所有网站权限，请重新授权。');
      }
      await store.setEnabledSites(sites);
      await store.setSiteAccess(accessMode, excludedHosts);
      step = 2;
    } else if (step === 2) {
      const values = document.querySelector<HTMLTextAreaElement>('#initial-keywords')!.value.split('\n').map((value) => value.trim()).filter(Boolean);
      for (const term of [...new Set(values)]) await store.upsertKeywordRule(buildKeywordRule({ term }));
      step = 3;
    } else {
      window.close();
      return;
    }
    renderStep();
  } catch (error) {
    showNotice(notice, error instanceof Error ? error.message : '设置失败，请重试。');
  } finally {
    next.disabled = false;
  }
});

document.querySelector('#demo-card')?.addEventListener('click', (event) => (event.currentTarget as HTMLElement).classList.remove('demo-blur'));

void store.getSnapshot().then((snapshot) => {
  sites = mergedSites(snapshot);
  originalSites = structuredClone(sites);
  accessMode = snapshot.accessMode;
  originalMode = snapshot.accessMode;
  excludedHosts = snapshot.excludedHosts;
  document.querySelector<HTMLInputElement>(`input[name="access-mode"][value="${accessMode}"]`)!.checked = true;
  setAccessModeVisibility(document, accessMode);
  renderExcludedHosts();
  renderSites();
  renderStep();
});

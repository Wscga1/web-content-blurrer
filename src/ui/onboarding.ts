import { createCustomSite, PRESET_SITES, sitesShareOrigin } from '../sites/site-catalog';
import { chromeSitePermissions, reconcileSites } from '../sites/site-permissions';
import { createRuleStore } from '../storage/rule-store';
import type { EnabledSite } from '../shared/types';
import { mergedSites, showNotice, siteOption } from './common';
import { buildKeywordRule } from './rule-form';

const store = createRuleStore();
const siteContainer = document.querySelector<HTMLElement>('#preset-sites')!;
const notice = document.querySelector<HTMLElement>('#onboarding-notice')!;
const next = document.querySelector<HTMLButtonElement>('#next')!;
const back = document.querySelector<HTMLButtonElement>('#back')!;
let sites: EnabledSite[] = structuredClone(PRESET_SITES);
let originalSites: EnabledSite[] = [];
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
      const selected = sites.filter((site) => site.enabled);
      if (selected.length === 0) throw new Error('至少选择一个网站。');
      const granted = await reconcileSites(originalSites, sites, chromeSitePermissions);
      if (!granted) throw new Error('未获得网站权限，请重新授权。');
      await store.setEnabledSites(sites);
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
  renderSites();
  renderStep();
});

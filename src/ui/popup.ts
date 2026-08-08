import { buildKeywordRule } from './rule-form';
import { createCustomSite, findSiteForUrl } from '../sites/site-catalog';
import { ALL_SITE_ORIGINS, chromeSitePermissions, disableSite, enableAllSites, enableSite } from '../sites/site-permissions';
import { createRuleStore } from '../storage/rule-store';
import type { EnabledSite, ExtensionMessage, PageStatus } from '../shared/types';
import { isSupportedUrl, mergedSites, showNotice } from './common';
import { getPopupSiteState, toggleAllModeHost } from './popup-site-state';

const store = createRuleStore();
const notice = document.querySelector<HTMLElement>('#notice')!;
const siteToggle = document.querySelector<HTMLInputElement>('#site-toggle')!;
const siteStatus = document.querySelector<HTMLElement>('#site-status')!;
const siteHost = document.querySelector<HTMLElement>('#site-host')!;
const blurCount = document.querySelector<HTMLElement>('#blur-count')!;
const quickKeyword = document.querySelector<HTMLInputElement>('#quick-keyword')!;
const quickAdd = document.querySelector<HTMLFormElement>('#quick-add')!;
const pickElement = document.querySelector<HTMLButtonElement>('#pick-element')!;

let currentTab: chrome.tabs.Tab | undefined;
let currentSite: EnabledSite | undefined;

async function pageStatus(tabId: number): Promise<PageStatus | undefined> {
  try {
    return await chrome.tabs.sendMessage(tabId, { type: 'GET_PAGE_STATUS' } satisfies ExtensionMessage);
  } catch {
    return undefined;
  }
}

async function injectCurrentTab(tabId: number): Promise<void> {
  if (await pageStatus(tabId)) return;
  await chrome.scripting.insertCSS({ target: { tabId }, files: ['content.css'] });
  await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
}

async function refresh(): Promise<void> {
  [currentTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!currentTab?.id || !isSupportedUrl(currentTab.url)) {
    siteHost.textContent = '';
    siteStatus.textContent = '不可用';
    showNotice(notice, '此页面不可用。Chrome 内部页面、扩展商店和 PDF 无法运行内容脚本。');
    siteToggle.disabled = true;
    quickKeyword.disabled = true;
    pickElement.disabled = true;
    return;
  }

  const snapshot = await store.getSnapshot();
  const sites = mergedSites(snapshot);
  const state = getPopupSiteState(currentTab.url, snapshot);
  const broadGranted = snapshot.accessMode !== 'all' || await chromeSitePermissions.hasOrigins(ALL_SITE_ORIGINS);
  const enabled = state.enabled && broadGranted;
  currentSite = findSiteForUrl(currentTab.url, sites) ?? createCustomSite(state.hostname!);
  currentSite = { ...currentSite, enabled };
  siteHost.textContent = state.hostname ?? '';
  siteToggle.checked = enabled;
  siteStatus.textContent = broadGranted ? (enabled ? '已启用' : '未启用') : '需重新授权';
  siteStatus.classList.toggle('on', enabled);
  quickKeyword.disabled = !enabled;
  pickElement.disabled = !enabled;
  const status = await pageStatus(currentTab.id);
  blurCount.textContent = String(status?.blurredCount ?? 0);
}

siteToggle.addEventListener('change', async () => {
  if (!currentSite || !currentTab?.id) return;
  siteToggle.disabled = true;
  try {
    const snapshot = await store.getSnapshot();
    const sites = mergedSites(snapshot);
    const index = sites.findIndex((site) => site.id === currentSite!.id);
    if (snapshot.accessMode === 'all') {
      const update = toggleAllModeHost(snapshot, new URL(currentTab.url!).hostname, siteToggle.checked);
      const granted = await enableAllSites(update.excludedHosts, chromeSitePermissions);
      if (!granted) throw new Error('未获得所有网站权限，可再次打开开关重新授权。');
      await store.setSiteAccess('all', update.excludedHosts);
      if (siteToggle.checked) await injectCurrentTab(currentTab.id);
      else await chrome.tabs.sendMessage(currentTab.id, { type: 'CLEAR_PAGE_EFFECTS' } satisfies ExtensionMessage).catch(() => undefined);
      return;
    }
    if (siteToggle.checked) {
      const granted = await enableSite(currentSite, chromeSitePermissions);
      if (!granted) throw new Error('未获得网站权限，可再次打开开关重新授权。');
      currentSite = { ...currentSite, enabled: true };
      if (index === -1) sites.push(currentSite);
      else sites[index] = currentSite;
      await store.setEnabledSites(sites);
      await injectCurrentTab(currentTab.id);
    } else {
      await chrome.tabs.sendMessage(currentTab.id, { type: 'CLEAR_PAGE_EFFECTS' } satisfies ExtensionMessage).catch(() => undefined);
      await disableSite(currentSite, chromeSitePermissions, sites.filter((site) => site.id !== currentSite!.id));
      currentSite = { ...currentSite, enabled: false };
      if (index >= 0) sites[index] = currentSite;
      await store.setEnabledSites(sites);
    }
  } catch (error) {
    siteToggle.checked = !siteToggle.checked;
    showNotice(notice, error instanceof Error ? error.message : '操作失败，请重试。');
  } finally {
    siteToggle.disabled = false;
    await refresh();
  }
});

quickAdd.addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    await store.upsertKeywordRule(buildKeywordRule({ term: quickKeyword.value }));
    quickKeyword.value = '';
    showNotice(notice, '关键词已添加。', 1800);
    window.setTimeout(() => void refresh(), 120);
  } catch (error) {
    showNotice(notice, error instanceof Error ? error.message : '无法添加关键词。');
  }
});

pickElement.addEventListener('click', async () => {
  if (!currentTab?.id) return;
  await chrome.tabs.sendMessage(currentTab.id, { type: 'START_ELEMENT_PICKER' } satisfies ExtensionMessage);
  window.close();
});

document.querySelector('#manage-rules')?.addEventListener('click', () => void chrome.tabs.create({ url: chrome.runtime.getURL('options.html#rules') }));
document.querySelector('#manage-sites')?.addEventListener('click', () => void chrome.tabs.create({ url: chrome.runtime.getURL('options.html#sites') }));

void refresh();

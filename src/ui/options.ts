import { createCustomSite, sitesShareOrigin } from '../sites/site-catalog';
import { chromeSitePermissions, disableSite, enableSite } from '../sites/site-permissions';
import { createRuleStore } from '../storage/rule-store';
import type { EnabledSite, ExtensionMessage, KeywordRule, RuleSnapshot } from '../shared/types';
import { mergedSites, showNotice, siteOption } from './common';
import { buildKeywordRule } from './rule-form';

const store = createRuleStore();
const notice = document.querySelector<HTMLElement>('#options-notice')!;
const keywordList = document.querySelector<HTMLElement>('#keyword-list')!;
const elementList = document.querySelector<HTMLElement>('#element-list')!;
const siteList = document.querySelector<HTMLElement>('#site-list')!;
const dialog = document.querySelector<HTMLDialogElement>('#rule-dialog')!;
const form = document.querySelector<HTMLFormElement>('#rule-form')!;
let snapshot: RuleSnapshot;
let sites: EnabledSite[];

function emptyState(message: string): HTMLElement {
  const element = document.createElement('div');
  element.className = 'empty';
  element.textContent = message;
  return element;
}

function actionButton(text: string, className: string, action: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `button ${className}`;
  button.textContent = text;
  button.addEventListener('click', action);
  return button;
}

function renderRules(): void {
  if (snapshot.keywordRules.length === 0) {
    keywordList.replaceChildren(emptyState('还没有关键词规则。'));
    return;
  }
  keywordList.replaceChildren(...snapshot.keywordRules.map((rule) => {
    const item = document.createElement('article');
    item.className = 'list-item';
    const copy = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = rule.term;
    const meta = document.createElement('p');
    const scope = rule.scope === 'global' ? '所有已启用网站' : `${rule.siteIds.length} 个指定网站`;
    meta.textContent = `${scope} · ${rule.aliases.length} 个别名 · ${rule.convertChinese ? '简繁同时匹配' : '仅原文'}`;
    copy.append(title, meta);
    const actions = document.createElement('div');
    actions.className = 'row';
    const toggle = document.createElement('label');
    toggle.className = 'switch';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = rule.enabled;
    checkbox.addEventListener('change', async () => {
      snapshot = await store.upsertKeywordRule({ ...rule, enabled: checkbox.checked, updatedAt: Date.now() });
      renderRules();
    });
    toggle.append(checkbox, document.createElement('span'));
    actions.append(
      toggle,
      actionButton('编辑', 'secondary', () => openRuleDialog(rule)),
      actionButton('删除', 'danger', () => void deleteRule(rule)),
    );
    item.append(copy, actions);
    return item;
  }));
}

async function deleteRule(rule: KeywordRule): Promise<void> {
  if (!window.confirm(`确定删除“${rule.term}”吗？`)) return;
  snapshot = await store.deleteKeywordRule(rule.id);
  renderRules();
}

function renderElements(): void {
  if (snapshot.elementRules.length === 0) {
    elementList.replaceChildren(emptyState('还没有手动选择的页面元素。'));
    return;
  }
  elementList.replaceChildren(...snapshot.elementRules.map((rule) => {
    const item = document.createElement('article');
    item.className = 'list-item';
    const copy = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = sites.find((site) => site.id === rule.siteId)?.label ?? rule.siteId;
    const meta = document.createElement('p');
    meta.textContent = '手动选择的页面区块';
    copy.append(title, meta);
    item.append(copy, actionButton('删除', 'danger', () => void (async () => {
      snapshot = await store.deleteElementRule(rule.id);
      renderElements();
    })()));
    return item;
  }));
}

async function clearOpenTabs(site: EnabledSite): Promise<void> {
  const tabs = await chrome.tabs.query({ url: site.originPatterns });
  await Promise.allSettled(tabs.filter((tab) => tab.id !== undefined).map((tab) => chrome.tabs.sendMessage(tab.id!, { type: 'CLEAR_PAGE_EFFECTS' } satisfies ExtensionMessage)));
}

function renderSites(): void {
  siteList.replaceChildren(...sites.map((site) => {
    const item = document.createElement('article');
    item.className = 'list-item';
    const copy = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = site.label;
    const meta = document.createElement('p');
    meta.textContent = site.originPatterns.map((pattern) => new URL(pattern.replace('/*', '/')).hostname).join('、');
    copy.append(title, meta);
    const toggle = document.createElement('label');
    toggle.className = 'switch';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = site.enabled;
    checkbox.addEventListener('change', async () => {
      checkbox.disabled = true;
      try {
        if (checkbox.checked) {
          const granted = await enableSite(site, chromeSitePermissions);
          if (!granted) throw new Error('未获得网站权限，可重新打开开关授权。');
        } else {
          await clearOpenTabs(site);
          await disableSite(site, chromeSitePermissions, sites.filter((current) => current.id !== site.id));
        }
        sites = sites.map((current) => current.id === site.id ? { ...current, enabled: checkbox.checked } : current);
        snapshot = await store.setEnabledSites(sites);
        renderSites();
      } catch (error) {
        checkbox.checked = !checkbox.checked;
        showNotice(notice, error instanceof Error ? error.message : '网站权限更新失败。');
      } finally {
        checkbox.disabled = false;
      }
    });
    toggle.append(checkbox, document.createElement('span'));
    item.append(copy, toggle);
    return item;
  }));
}

function renderRuleSites(selected: string[]): void {
  const container = document.querySelector<HTMLElement>('#rule-sites')!;
  const enabledSites = sites.filter((site) => site.enabled);
  container.replaceChildren(...enabledSites.map((site) => siteOption(site, selected.includes(site.id))));
}

function openRuleDialog(rule?: KeywordRule): void {
  document.querySelector<HTMLElement>('#dialog-title')!.textContent = rule ? '编辑关键词' : '添加关键词';
  document.querySelector<HTMLInputElement>('#rule-id')!.value = rule?.id ?? '';
  document.querySelector<HTMLInputElement>('#rule-term')!.value = rule?.term ?? '';
  document.querySelector<HTMLTextAreaElement>('#rule-aliases')!.value = rule?.aliases.join('、') ?? '';
  document.querySelector<HTMLInputElement>('#rule-convert')!.checked = rule?.convertChinese ?? true;
  const scope = document.querySelector<HTMLSelectElement>('#rule-scope')!;
  scope.value = rule?.scope ?? 'global';
  renderRuleSites(rule?.siteIds ?? []);
  document.querySelector<HTMLElement>('#rule-sites')!.hidden = scope.value !== 'sites';
  dialog.showModal();
}

document.querySelector('#add-rule')?.addEventListener('click', () => openRuleDialog());
document.querySelector('#close-dialog')?.addEventListener('click', () => dialog.close());
document.querySelector('#cancel-dialog')?.addEventListener('click', () => dialog.close());
document.querySelector('#rule-scope')?.addEventListener('change', (event) => {
  document.querySelector<HTMLElement>('#rule-sites')!.hidden = (event.target as HTMLSelectElement).value !== 'sites';
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    const id = document.querySelector<HTMLInputElement>('#rule-id')!.value;
    const existing = snapshot.keywordRules.find((rule) => rule.id === id);
    const scope = document.querySelector<HTMLSelectElement>('#rule-scope')!.value as 'global' | 'sites';
    const selectedSites = [...document.querySelectorAll<HTMLInputElement>('#rule-sites input:checked')].map((input) => input.value);
    if (scope === 'sites' && selectedSites.length === 0) throw new Error('请至少选择一个网站。');
    const built = buildKeywordRule({
      term: document.querySelector<HTMLInputElement>('#rule-term')!.value,
      aliasesText: document.querySelector<HTMLTextAreaElement>('#rule-aliases')!.value,
      convertChinese: document.querySelector<HTMLInputElement>('#rule-convert')!.checked,
      scope,
      siteIds: scope === 'sites' ? selectedSites : [],
      id: id || undefined,
      now: existing?.createdAt,
    });
    snapshot = await store.upsertKeywordRule({ ...built, enabled: existing?.enabled ?? true, createdAt: existing?.createdAt ?? built.createdAt, updatedAt: Date.now() });
    dialog.close();
    renderRules();
  } catch (error) {
    showNotice(notice, error instanceof Error ? error.message : '无法保存规则。');
  }
});

document.querySelectorAll<HTMLButtonElement>('.tab').forEach((tab) => tab.addEventListener('click', () => {
  const target = tab.dataset.tab!;
  location.hash = target;
  document.querySelectorAll('.tab').forEach((item) => item.classList.toggle('active', item === tab));
  document.querySelectorAll<HTMLElement>('.tab-panel').forEach((panel) => { panel.hidden = panel.dataset.panel !== target; });
}));

document.querySelector('#options-add-domain')?.addEventListener('click', () => {
  const input = document.querySelector<HTMLInputElement>('#options-domain')!;
  try {
    const custom = createCustomSite(input.value);
    if (sites.some((site) => sitesShareOrigin(site, custom))) throw new Error('该域名已经在网站列表中。');
    sites.push(custom);
    input.value = '';
    void store.setEnabledSites(sites).then((updated) => { snapshot = updated; renderSites(); });
  } catch (error) {
    showNotice(notice, error instanceof Error ? error.message : '无法添加域名。');
  }
});

async function start(): Promise<void> {
  snapshot = await store.getSnapshot();
  sites = mergedSites(snapshot);
  if (snapshot.enabledSites.length === 0) snapshot = await store.setEnabledSites(sites);
  renderRules();
  renderElements();
  renderSites();
  const initial = location.hash.slice(1) || 'rules';
  document.querySelector<HTMLButtonElement>(`.tab[data-tab="${initial}"]`)?.click();
}

void start();

import { createRuleStore } from '../storage/rule-store';
import { findSiteForUrl } from '../sites/site-catalog';
import type { ExtensionMessage, PageStatus, RuleSnapshot } from '../shared/types';
import { applyBlur, blurredCount, clearAllBlur, installRevealHandler } from './blur-manager';
import { ElementPicker } from './element-picker';
import { MutationScheduler } from './mutation-scheduler';
import { scanRoot } from './scanner';
import { createElementRule } from './selector-tools';
import { SITE_ADAPTERS } from './site-adapters';
import { claimContentRuntime } from './runtime-singleton';

const store = createRuleStore();
let snapshot: RuleSnapshot;
let siteId = '';
let filteringActive = false;
let observer: MutationObserver | undefined;

const picker = new ElementPicker(document, (element) => {
  if (!siteId) return;
  const rule = createElementRule(element, siteId, `${location.origin}/*`);
  applyBlur(element);
  void store.upsertElementRule(rule).then((updated) => {
    snapshot = updated;
  });
});

const scheduler = new MutationScheduler((nodes) => {
  if (!filteringActive) return;
  const adapter = SITE_ADAPTERS[siteId];
  for (const node of nodes) {
    const root = node instanceof Text ? node.parentElement : node;
    if (root?.isConnected) scanRoot(root, snapshot, siteId, adapter);
  }
});

function status(): PageStatus {
  return {
    available: true,
    enabled: filteringActive,
    ...(siteId ? { siteId } : {}),
    blurredCount: blurredCount(document),
    pickerActive: picker.active,
  };
}

function scanPage(): void {
  if (!filteringActive || !document.body) return;
  scanRoot(document.body, snapshot, siteId, SITE_ADAPTERS[siteId]);
}

function activate(nextSnapshot: RuleSnapshot): void {
  snapshot = nextSnapshot;
  const site = findSiteForUrl(location.href, snapshot.enabledSites.filter((item) => item.enabled));
  if (!site) {
    deactivate();
    return;
  }
  siteId = site.id;
  filteringActive = true;
  clearAllBlur(document);
  scanPage();
  observer?.disconnect();
  observer = new MutationObserver((mutations) => {
    const nodes: Node[] = [];
    for (const mutation of mutations) {
      if (mutation.type === 'characterData') nodes.push(mutation.target);
      mutation.addedNodes.forEach((node) => nodes.push(node));
    }
    scheduler.enqueue(nodes);
  });
  observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
}

function deactivate(): void {
  filteringActive = false;
  picker.stop();
  scheduler.clear();
  observer?.disconnect();
  observer = undefined;
  clearAllBlur(document);
}

function handleMessage(message: ExtensionMessage): PageStatus {
  switch (message.type) {
    case 'APPLY_RULE_SNAPSHOT':
      activate(message.snapshot);
      break;
    case 'START_ELEMENT_PICKER':
      if (filteringActive) picker.start();
      break;
    case 'STOP_ELEMENT_PICKER':
      picker.stop();
      break;
    case 'CLEAR_PAGE_EFFECTS':
      deactivate();
      break;
    case 'GET_PAGE_STATUS':
      break;
  }
  return status();
}

async function start(): Promise<void> {
  if (window.top !== window) return;
  if (!document.body) await new Promise<void>((resolve) => document.addEventListener('DOMContentLoaded', () => resolve(), { once: true }));
  snapshot = await store.getSnapshot();
  activate(snapshot);
  installRevealHandler(document);

  chrome.runtime.onMessage.addListener((message: ExtensionMessage, _sender, sendResponse) => {
    sendResponse(handleMessage(message));
  });
  chrome.storage.onChanged.addListener((_changes, areaName) => {
    if (areaName !== 'local') return;
    void store.getSnapshot().then(activate);
  });
}

claimContentRuntime(globalThis as unknown as Record<string, unknown>, () => void start());

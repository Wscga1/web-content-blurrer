import { PRESET_SITES } from '../sites/site-catalog';
import { createRuleStore } from '../storage/rule-store';
import type { ExtensionMessage } from '../shared/types';

const store = createRuleStore();

async function broadcastSnapshot(): Promise<void> {
  const snapshot = await store.getSnapshot();
  const tabs = await chrome.tabs.query({});
  const message: ExtensionMessage = { type: 'APPLY_RULE_SNAPSHOT', snapshot };
  await Promise.allSettled(
    tabs.filter((tab) => tab.id !== undefined).map((tab) => chrome.tabs.sendMessage(tab.id!, message)),
  );
}

chrome.runtime.onInstalled.addListener((details) => {
  void (async () => {
    const snapshot = await store.getSnapshot();
    if (snapshot.enabledSites.length === 0) await store.setEnabledSites(structuredClone(PRESET_SITES));
    if (details.reason === 'install') await chrome.tabs.create({ url: chrome.runtime.getURL('onboarding.html') });
  })();
});

chrome.storage.onChanged.addListener((_changes, areaName) => {
  if (areaName === 'local') void broadcastSnapshot();
});

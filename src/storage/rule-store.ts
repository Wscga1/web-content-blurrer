import type { ElementRule, EnabledSite, KeywordRule, RuleSnapshot } from '../shared/types';

const STORAGE_KEY = 'ruleSnapshot';

export interface StorageAreaLike {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

export function createEmptySnapshot(): RuleSnapshot {
  return { version: 0, keywordRules: [], elementRules: [], enabledSites: [] };
}

function cloneSnapshot(snapshot: RuleSnapshot): RuleSnapshot {
  return structuredClone(snapshot);
}

function isSnapshot(value: unknown): value is RuleSnapshot {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<RuleSnapshot>;
  return (
    Number.isInteger(candidate.version) &&
    Array.isArray(candidate.keywordRules) &&
    Array.isArray(candidate.elementRules) &&
    Array.isArray(candidate.enabledSites)
  );
}

export function createRuleStore(storage: StorageAreaLike = chrome.storage.local) {
  async function getSnapshot(): Promise<RuleSnapshot> {
    const result = await storage.get(STORAGE_KEY);
    const snapshot = result[STORAGE_KEY];
    return cloneSnapshot(isSnapshot(snapshot) ? snapshot : createEmptySnapshot());
  }

  async function write(mutator: (snapshot: RuleSnapshot) => void): Promise<RuleSnapshot> {
    const snapshot = await getSnapshot();
    mutator(snapshot);
    snapshot.version += 1;
    await storage.set({ [STORAGE_KEY]: snapshot });
    return cloneSnapshot(snapshot);
  }

  return {
    getSnapshot,
    saveSnapshot(snapshot: RuleSnapshot) {
      return write((current) => {
        current.keywordRules = cloneSnapshot(snapshot).keywordRules;
        current.elementRules = cloneSnapshot(snapshot).elementRules;
        current.enabledSites = cloneSnapshot(snapshot).enabledSites;
      });
    },
    upsertKeywordRule(rule: KeywordRule) {
      return write((snapshot) => {
        const index = snapshot.keywordRules.findIndex((item) => item.id === rule.id);
        if (index === -1) snapshot.keywordRules.push(structuredClone(rule));
        else snapshot.keywordRules[index] = structuredClone(rule);
      });
    },
    deleteKeywordRule(id: string) {
      return write((snapshot) => {
        snapshot.keywordRules = snapshot.keywordRules.filter((rule) => rule.id !== id);
      });
    },
    upsertElementRule(rule: ElementRule) {
      return write((snapshot) => {
        const index = snapshot.elementRules.findIndex((item) => item.id === rule.id);
        if (index === -1) snapshot.elementRules.push(structuredClone(rule));
        else snapshot.elementRules[index] = structuredClone(rule);
      });
    },
    deleteElementRule(id: string) {
      return write((snapshot) => {
        snapshot.elementRules = snapshot.elementRules.filter((rule) => rule.id !== id);
      });
    },
    setEnabledSites(sites: EnabledSite[]) {
      return write((snapshot) => {
        snapshot.enabledSites = structuredClone(sites);
      });
    },
  };
}

export type RuleStore = ReturnType<typeof createRuleStore>;

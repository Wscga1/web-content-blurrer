import type { ElementRule, EnabledSite, KeywordRule, RuleSnapshot, SiteAccessMode } from '../shared/types';

const STORAGE_KEY = 'ruleSnapshot';

export interface StorageAreaLike {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

export function createEmptySnapshot(): RuleSnapshot {
  return {
    version: 0,
    keywordRules: [],
    elementRules: [],
    enabledSites: [],
    accessMode: 'selected',
    excludedHosts: [],
  };
}

function cloneSnapshot(snapshot: RuleSnapshot): RuleSnapshot {
  return structuredClone(snapshot);
}

type LegacyRuleSnapshot = Omit<RuleSnapshot, 'accessMode' | 'excludedHosts'> &
  Partial<Pick<RuleSnapshot, 'accessMode' | 'excludedHosts'>>;

function isSnapshot(value: unknown): value is LegacyRuleSnapshot {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<RuleSnapshot>;
  return (
    Number.isInteger(candidate.version) &&
    Array.isArray(candidate.keywordRules) &&
    Array.isArray(candidate.elementRules) &&
    Array.isArray(candidate.enabledSites)
  );
}

function normalizeHosts(hosts: string[]): string[] {
  return [...new Set(hosts.map((host) => host.trim().toLowerCase()).filter(Boolean))];
}

function migrateSnapshot(snapshot: LegacyRuleSnapshot): RuleSnapshot {
  return {
    ...snapshot,
    accessMode: snapshot.accessMode === 'all' ? 'all' : 'selected',
    excludedHosts: Array.isArray(snapshot.excludedHosts)
      ? normalizeHosts(snapshot.excludedHosts.filter((host): host is string => typeof host === 'string'))
      : [],
  };
}

export function createRuleStore(storage: StorageAreaLike = chrome.storage.local) {
  async function getSnapshot(): Promise<RuleSnapshot> {
    const result = await storage.get(STORAGE_KEY);
    const snapshot = result[STORAGE_KEY];
    return cloneSnapshot(isSnapshot(snapshot) ? migrateSnapshot(snapshot) : createEmptySnapshot());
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
        const next = cloneSnapshot(snapshot);
        current.keywordRules = next.keywordRules;
        current.elementRules = next.elementRules;
        current.enabledSites = next.enabledSites;
        current.accessMode = next.accessMode;
        current.excludedHosts = normalizeHosts(next.excludedHosts);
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
    setSiteAccess(accessMode: SiteAccessMode, excludedHosts: string[]) {
      return write((snapshot) => {
        snapshot.accessMode = accessMode;
        snapshot.excludedHosts = normalizeHosts(excludedHosts);
      });
    },
  };
}

export type RuleStore = ReturnType<typeof createRuleStore>;

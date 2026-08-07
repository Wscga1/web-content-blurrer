import { describe, expect, it } from 'vitest';
import { createRuleStore, createEmptySnapshot } from '../../src/storage/rule-store';
import type { KeywordRule } from '../../src/shared/types';

function memoryStorage() {
  const state: Record<string, unknown> = {};
  return {
    async get(key: string) {
      return { [key]: state[key] };
    },
    async set(items: Record<string, unknown>) {
      Object.assign(state, items);
    },
  };
}

const rule: KeywordRule = {
  id: 'rule-1',
  term: '剧透',
  aliases: ['透剧'],
  convertChinese: true,
  scope: 'global',
  siteIds: [],
  enabled: true,
  createdAt: 1,
  updatedAt: 1,
};

describe('rule store', () => {
  it('returns an isolated empty snapshot before the first write', async () => {
    const store = createRuleStore(memoryStorage());
    const first = await store.getSnapshot();
    first.keywordRules.push(rule);
    expect((await store.getSnapshot()).keywordRules).toEqual([]);
  });

  it('upserts a keyword rule and increments the snapshot version', async () => {
    const store = createRuleStore(memoryStorage());
    await store.upsertKeywordRule(rule);
    await store.upsertKeywordRule({ ...rule, term: '体育赛果', updatedAt: 2 });
    const snapshot = await store.getSnapshot();
    expect(snapshot.version).toBe(2);
    expect(snapshot.keywordRules).toEqual([{ ...rule, term: '体育赛果', updatedAt: 2 }]);
  });

  it('repairs malformed persisted data without throwing', async () => {
    const storage = memoryStorage();
    await storage.set({ ruleSnapshot: { version: 'bad', keywordRules: null } });
    const snapshot = await createRuleStore(storage).getSnapshot();
    expect(snapshot).toEqual(createEmptySnapshot());
  });
});

import { describe, expect, it } from 'vitest';
import { buildKeywordRule, parseAliases } from '../../src/ui/rule-form';

describe('keyword form helpers', () => {
  it('parses comma and newline separated aliases without duplicates', () => {
    expect(parseAliases('透剧,  spoiler\n透剧，爆雷')).toEqual(['透剧', 'spoiler', '爆雷']);
  });

  it('builds a global rule with Chinese conversion enabled by default', () => {
    const rule = buildKeywordRule({ term: '  剧透  ', aliasesText: '透剧', now: 100, id: 'rule-1' });
    expect(rule).toEqual({
      id: 'rule-1',
      term: '剧透',
      aliases: ['透剧'],
      convertChinese: true,
      scope: 'global',
      siteIds: [],
      enabled: true,
      createdAt: 100,
      updatedAt: 100,
    });
  });

  it('rejects an empty keyword', () => {
    expect(() => buildKeywordRule({ term: ' ', aliasesText: '', now: 1, id: 'x' })).toThrow('请输入关键词');
  });
});

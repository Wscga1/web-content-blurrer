import { describe, expect, it } from 'vitest';
import { buildSearchTerms, matchesRule, normalizeText } from '../../src/rules/rule-engine';
import type { KeywordRule } from '../../src/shared/types';

const baseRule: KeywordRule = {
  id: 'rule-1',
  term: '后台',
  aliases: ['後臺', '  HT  ', '后台'],
  convertChinese: true,
  scope: 'global',
  siteIds: [],
  enabled: true,
  createdAt: 1,
  updatedAt: 1,
};

describe('normalizeText', () => {
  it('normalizes unicode width, casing, and repeated whitespace', () => {
    expect(normalizeText('ＡＢＣ\n  Test')).toBe('abc test');
  });
});

describe('buildSearchTerms', () => {
  it('adds simplified and traditional variants while removing duplicates', () => {
    expect(buildSearchTerms(baseRule)).toEqual(['后台', '後臺', 'ht']);
  });

  it('does not generate converted variants when conversion is disabled', () => {
    expect(buildSearchTerms({ ...baseRule, convertChinese: false, aliases: [] })).toEqual(['后台']);
  });
});

describe('matchesRule', () => {
  it('matches an enabled global rule through an alias', () => {
    expect(matchesRule('这是 HT 工具', baseRule, 'zhihu')).toBe(true);
  });

  it('matches a site-scoped rule only on configured sites', () => {
    const rule = { ...baseRule, scope: 'sites' as const, siteIds: ['bilibili'] };
    expect(matchesRule('系统后台', rule, 'bilibili')).toBe(true);
    expect(matchesRule('系统后台', rule, 'zhihu')).toBe(false);
  });

  it('does not match a disabled or empty rule', () => {
    expect(matchesRule('系统后台', { ...baseRule, enabled: false }, 'zhihu')).toBe(false);
    expect(matchesRule('系统后台', { ...baseRule, term: ' ', aliases: [] }, 'zhihu')).toBe(false);
  });
});

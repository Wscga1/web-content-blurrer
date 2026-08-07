import * as OpenCC from 'opencc-js';
import type { KeywordRule } from '../shared/types';

const toSimplified = OpenCC.Converter({ from: 't', to: 'cn' });
const toTraditional = OpenCC.Converter({ from: 'cn', to: 't' });

export function normalizeText(value: string): string {
  return value.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase();
}

export function buildSearchTerms(rule: KeywordRule): string[] {
  const terms = [rule.term, ...rule.aliases];
  const unique = new Set<string>();

  for (const source of terms) {
    const normalized = normalizeText(source);
    if (!normalized) continue;
    unique.add(normalized);
    if (rule.convertChinese) {
      unique.add(normalizeText(toSimplified(normalized)));
      unique.add(normalizeText(toTraditional(normalized)));
    }
  }

  return [...unique].filter(Boolean);
}

export function matchesRule(text: string, rule: KeywordRule, siteId: string): boolean {
  if (!rule.enabled) return false;
  if (rule.scope === 'sites' && !rule.siteIds.includes(siteId)) return false;
  const normalized = normalizeText(text);
  if (!normalized) return false;
  return buildSearchTerms(rule).some((term) => normalized.includes(term));
}

export interface CompiledRuleMatcher {
  terms: readonly string[];
  matches(text: string): boolean;
}

export function compileRuleMatcher(rules: KeywordRule[], siteId: string): CompiledRuleMatcher {
  const terms = [...new Set(rules
    .filter((rule) => rule.enabled && (rule.scope === 'global' || rule.siteIds.includes(siteId)))
    .flatMap(buildSearchTerms))];
  return {
    terms,
    matches(text: string) {
      const normalized = normalizeText(text);
      return Boolean(normalized && terms.some((term) => normalized.includes(term)));
    },
  };
}

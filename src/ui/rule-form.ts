import type { KeywordRule } from '../shared/types';
import { createLocalId } from '../shared/local-id';

export function parseAliases(value: string): string[] {
  return [...new Set(value.split(/[,\n，]/u).map((item) => item.trim()).filter(Boolean))];
}

export function buildKeywordRule(input: {
  term: string;
  aliasesText?: string;
  convertChinese?: boolean;
  scope?: 'global' | 'sites';
  siteIds?: string[];
  now?: number;
  id?: string;
}): KeywordRule {
  const term = input.term.trim();
  if (!term) throw new Error('请输入关键词');
  const now = input.now ?? Date.now();
  return {
    id: input.id ?? createLocalId(),
    term,
    aliases: parseAliases(input.aliasesText ?? ''),
    convertChinese: input.convertChinese ?? true,
    scope: input.scope ?? 'global',
    siteIds: input.siteIds ?? [],
    enabled: true,
    createdAt: now,
    updatedAt: now,
  };
}

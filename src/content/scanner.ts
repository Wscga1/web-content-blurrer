import { compileRuleMatcher, type CompiledRuleMatcher } from '../rules/rule-engine';
import type { RuleSnapshot } from '../shared/types';
import { applyBlur } from './blur-manager';
import { resolveBlock } from './block-resolver';
import { resolveElementRule } from './selector-tools';
import type { SiteAdapter } from './site-adapters';
import { patternMatchesOrigin } from '../sites/site-catalog';

const IGNORED_PARENT = 'script, style, noscript, textarea, input, select, option, [data-wcb-ui]';
const MAX_TEXT_LENGTH = 10_000;
const matcherCache = new WeakMap<RuleSnapshot, Map<string, CompiledRuleMatcher>>();

function matcherFor(snapshot: RuleSnapshot, siteId: string): CompiledRuleMatcher {
  let bySite = matcherCache.get(snapshot);
  if (!bySite) {
    bySite = new Map();
    matcherCache.set(snapshot, bySite);
  }
  let matcher = bySite.get(siteId);
  if (!matcher) {
    matcher = compileRuleMatcher(snapshot.keywordRules, siteId);
    bySite.set(siteId, matcher);
  }
  return matcher;
}

function isVisibleText(textNode: Text): boolean {
  const parent = textNode.parentElement;
  if (!parent || parent.closest(IGNORED_PARENT)) return false;
  if (parent.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
  const style = getComputedStyle(parent);
  return style.display !== 'none' && style.visibility !== 'hidden';
}

function collectTextNodes(root: Node): Text[] {
  const documentRef = root.ownerDocument ?? document;
  const walker = documentRef.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    if (current instanceof Text && current.data.trim() && isVisibleText(current)) nodes.push(current);
    current = walker.nextNode();
  }
  return nodes;
}

function textDigest(text: string): string {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `${text.length}:${hash >>> 0}`;
}

export function scanRoot(
  root: Node,
  snapshot: RuleSnapshot,
  siteId: string,
  adapter?: SiteAdapter,
  currentOrigin = location.origin,
): Set<HTMLElement> {
  const blocks = new Set<HTMLElement>();
  const matcher = matcherFor(snapshot, siteId);
  const visitedParents = new Set<HTMLElement>();

  for (const textNode of collectTextNodes(root)) {
    const parent = textNode.parentElement;
    if (!parent || visitedParents.has(parent)) continue;
    visitedParents.add(parent);
    const text = (parent.textContent ?? textNode.data).slice(0, MAX_TEXT_LENGTH);
    const scanKey = `${snapshot.version}:${textDigest(text)}`;
    if (parent.dataset.wcbScan === scanKey) continue;
    parent.dataset.wcbScan = scanKey;
    if (!matcher.matches(text)) continue;
    const block = resolveBlock(textNode, adapter);
    if (block) blocks.add(block);
  }

  const documentRef = root.ownerDocument ?? document;
  for (const rule of snapshot.elementRules) {
    if (!rule.enabled || rule.siteId !== siteId || !patternMatchesOrigin(rule.originPattern, currentOrigin)) continue;
    const element = resolveElementRule(rule, documentRef);
    if (element) blocks.add(element);
  }

  blocks.forEach(applyBlur);
  return blocks;
}

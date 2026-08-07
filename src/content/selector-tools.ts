import type { ElementFingerprint, ElementRule } from '../shared/types';
import { createLocalId } from '../shared/local-id';

function safeClasses(element: HTMLElement): string[] {
  return [...element.classList].filter(
    (className) => className.length <= 40 && !/^(?:active|selected|hover|focus)$/iu.test(className) && !/\d{4,}/u.test(className),
  );
}

function escapeAttribute(value: string): string {
  return value.replace(/["\\]/gu, '\\$&');
}

function tagSelector(element: HTMLElement): string {
  const classes = safeClasses(element).slice(0, 2);
  return `${element.tagName.toLowerCase()}${classes.map((value) => `.${value.replace(/[^a-zA-Z0-9_-]/gu, '\\$&')}`).join('')}`;
}

function structuralSelector(element: HTMLElement): string {
  const path: string[] = [];
  let current: HTMLElement | null = element;
  const body = element.ownerDocument.body;
  while (current && current !== body && path.length < 4) {
    let segment = tagSelector(current);
    const siblings = current.parentElement ? [...current.parentElement.children].filter((node) => node.tagName === current?.tagName) : [];
    if (siblings.length > 1) segment += `:nth-of-type(${siblings.indexOf(current) + 1})`;
    path.unshift(segment);
    current = current.parentElement;
  }
  return path.join(' > ');
}

export function fingerprintElement(element: HTMLElement): ElementFingerprint {
  const role = element.getAttribute('role') ?? undefined;
  return {
    tag: element.tagName.toLowerCase(),
    ...(role ? { role } : {}),
    stableClasses: safeClasses(element),
    ancestorTags: ancestorTags(element),
  };
}

function ancestorTags(element: HTMLElement): string[] {
  const tags: string[] = [];
  let current = element.parentElement;
  while (current && current !== document.body && tags.length < 3) {
    tags.push(current.tagName.toLowerCase());
    current = current.parentElement;
  }
  return tags;
}

export function createElementRule(element: HTMLElement, siteId: string, originPattern: string): ElementRule {
  const selectors: string[] = [structuralSelector(element)];
  const root = element.ownerDocument;
  const addUnique = (selector: string) => {
    try {
      if (root.querySelectorAll(selector).length === 1) selectors.push(selector);
    } catch {
      // Skip selectors that cannot be safely queried.
    }
  };
  for (const attribute of ['data-testid', 'data-e2e', 'data-id']) {
    const value = element.getAttribute(attribute);
    if (value) addUnique(`[${attribute}="${escapeAttribute(value)}"]`);
  }
  if (element.id && !/\d{4,}/u.test(element.id)) addUnique(`#${element.id.replace(/[^a-zA-Z0-9_-]/gu, '\\$&')}`);
  const simple = tagSelector(element);
  if (simple !== element.tagName.toLowerCase()) addUnique(simple);

  return {
    id: createLocalId(),
    siteId,
    originPattern,
    selectors: [...new Set(selectors)],
    fingerprint: fingerprintElement(element),
    enabled: true,
  };
}

function matchesFingerprint(element: HTMLElement, fingerprint: ElementFingerprint): boolean {
  if (element.tagName.toLowerCase() !== fingerprint.tag) return false;
  if (fingerprint.role && element.getAttribute('role') !== fingerprint.role) return false;
  return fingerprint.stableClasses.every((className) => element.classList.contains(className));
}

export function resolveElementRule(rule: ElementRule, root: Document): HTMLElement | null {
  for (const selector of rule.selectors) {
    try {
      const element = root.querySelector<HTMLElement>(selector);
      if (element && matchesFingerprint(element, rule.fingerprint)) return element;
    } catch {
      // Invalid selectors are ignored conservatively.
    }
  }
  return null;
}

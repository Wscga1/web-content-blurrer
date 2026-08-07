import type { SiteAdapter } from './site-adapters';

const FORBIDDEN_ANCESTORS = 'nav, header, footer, aside, form, [role="navigation"]';
const FORBIDDEN_TARGETS = new Set(['HTML', 'BODY', 'MAIN', 'NAV', 'HEADER', 'FOOTER', 'ASIDE']);
const GENERIC_CARD = 'article, [role="article"], li, [class*="card"], [class*="Card"], [class*="feed"], [class*="result"]';
const GENERIC_TITLE = 'h1, h2, h3, h4, h5, h6, [role="heading"]';
const GENERIC_BODY = 'p, blockquote, pre, dd, dt';

function matchesOrClosest(element: HTMLElement, selectors: string[]): HTMLElement | null {
  for (const selector of selectors) {
    if (element.matches(selector)) return element;
    const match = element.closest<HTMLElement>(selector);
    if (match) return match;
  }
  return null;
}

function isSafeTarget(element: HTMLElement | null): element is HTMLElement {
  if (!element || FORBIDDEN_TARGETS.has(element.tagName)) return false;
  if (element.closest(FORBIDDEN_ANCESTORS)) return false;
  if (/(?:sidebar|column|layout|container-main)/iu.test(element.className)) return false;

  const rect = element.getBoundingClientRect();
  const viewportArea = Math.max(1, window.innerWidth * window.innerHeight);
  if (rect.width > 0 && rect.height > 0 && rect.width * rect.height > viewportArea * 0.65) return false;
  return true;
}

function resolveTitleCard(element: HTMLElement, adapter?: SiteAdapter): HTMLElement | null {
  const title = matchesOrClosest(element, adapter?.titleSelectors ?? []) ?? element.closest<HTMLElement>(GENERIC_TITLE);
  if (!title) return null;
  const card = matchesOrClosest(title, adapter?.cardSelectors ?? []) ?? title.closest<HTMLElement>(GENERIC_CARD) ?? title.parentElement;
  return isSafeTarget(card) ? card : isSafeTarget(title) ? title : null;
}

function resolveBodyBlock(element: HTMLElement, adapter?: SiteAdapter): HTMLElement | null {
  const body = element.closest<HTMLElement>(GENERIC_BODY) ?? matchesOrClosest(element, adapter?.bodySelectors ?? []);
  return isSafeTarget(body) ? body : null;
}

export function resolveBlock(textNode: Text, siteAdapter?: SiteAdapter): HTMLElement | null {
  const parent = textNode.parentElement;
  if (!parent || parent.closest(FORBIDDEN_ANCESTORS)) return null;

  const titleCard = resolveTitleCard(parent, siteAdapter);
  if (titleCard) return titleCard;

  const bodyBlock = resolveBodyBlock(parent, siteAdapter);
  if (bodyBlock) return bodyBlock;

  const fallback = parent.closest<HTMLElement>('p, li, blockquote, article, section, div') ?? parent;
  return isSafeTarget(fallback) ? fallback : null;
}

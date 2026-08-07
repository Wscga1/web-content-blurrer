import { describe, expect, it } from 'vitest';
import { createElementRule, resolveElementRule } from '../../src/content/selector-tools';

describe('element selectors', () => {
  it('resolves the selected item when stable attributes are repeated', () => {
    document.body.innerHTML = `
      <main><article><button data-testid="hide">一</button></article>
      <article><button data-testid="hide">二</button></article></main>`;
    const selected = document.querySelectorAll<HTMLElement>('button')[1]!;
    const rule = createElementRule(selected, 'example', 'https://example.com/*');
    expect(resolveElementRule(rule, document)).toBe(selected);
    expect(rule.selectors).not.toContain('[data-testid="hide"]');
  });
});

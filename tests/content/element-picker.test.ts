import { describe, expect, it, vi } from 'vitest';
import { createElementRule, resolveElementRule } from '../../src/content/selector-tools';
import { ElementPicker } from '../../src/content/element-picker';

describe('selector tools', () => {
  it('prefers stable data attributes and resolves the saved element', () => {
    document.body.innerHTML = '<main><article data-testid="feed-card" class="card active"><h2>text</h2></article></main>';
    const element = document.querySelector<HTMLElement>('article')!;
    const rule = createElementRule(element, 'custom-example', 'https://example.com/*');
    expect(rule.selectors).toContain('[data-testid="feed-card"]');
    expect(resolveElementRule(rule, document)).toBe(element);
    expect(rule.fingerprint.tag).toBe('article');
  });

  it('returns null when selectors no longer resolve instead of widening scope', () => {
    document.body.innerHTML = '<article class="new-card">text</article>';
    const rule = createElementRule(document.querySelector('article')!, 'site', 'https://example.com/*');
    document.body.innerHTML = '<main><section>changed</section></main>';
    expect(resolveElementRule(rule, document)).toBeNull();
  });
});

describe('element picker', () => {
  it('outlines on hover, confirms on click, and exits', () => {
    document.body.innerHTML = '<article id="card">text</article>';
    const selected = vi.fn();
    const picker = new ElementPicker(document, selected);
    picker.start();
    const card = document.querySelector<HTMLElement>('#card')!;
    card.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    expect(card.classList.contains('wcb-picker-target')).toBe(true);
    card.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(selected).toHaveBeenCalledWith(card);
    expect(picker.active).toBe(false);
  });

  it('cancels with Escape without selecting an element', () => {
    const selected = vi.fn();
    const picker = new ElementPicker(document, selected);
    picker.start();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(selected).not.toHaveBeenCalled();
    expect(picker.active).toBe(false);
  });
});

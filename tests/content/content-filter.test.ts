import { describe, expect, it, vi } from 'vitest';
import { applyBlur, clearAllBlur, installRevealHandler } from '../../src/content/blur-manager';
import { scanRoot } from '../../src/content/scanner';
import type { KeywordRule, RuleSnapshot } from '../../src/shared/types';
import type { ElementRule } from '../../src/shared/types';

const rule: KeywordRule = {
  id: 'rule-1',
  term: '剧透',
  aliases: [],
  convertChinese: true,
  scope: 'global',
  siteIds: [],
  enabled: true,
  createdAt: 1,
  updatedAt: 1,
};

const snapshot: RuleSnapshot = {
  version: 1,
  keywordRules: [rule],
  elementRules: [],
  enabledSites: [],
  accessMode: 'selected',
  excludedHosts: [],
};

describe('content scanning', () => {
  it('blurs only resolved blocks whose visible text matches a rule', () => {
    document.body.innerHTML = '<article id="hit"><h2>剧透标题</h2></article><article id="safe"><h2>普通标题</h2></article>';
    const blocks = scanRoot(document.body, snapshot, 'custom-example');
    expect([...blocks].map((element) => element.id)).toEqual(['hit']);
    expect(document.querySelector('#hit')?.classList.contains('wcb-blurred')).toBe(true);
    expect(document.querySelector('#safe')?.classList.contains('wcb-blurred')).toBe(false);
  });

  it('ignores scripts, form controls, hidden nodes, and extension UI', () => {
    document.body.innerHTML = `
      <script>剧透</script><textarea>剧透</textarea>
      <p id="hidden" hidden>剧透</p><p id="ui" data-wcb-ui>剧透</p>`;
    expect(scanRoot(document.body, snapshot, 'custom-example').size).toBe(0);
  });

  it('skips unchanged text until the rule snapshot version changes', () => {
    document.body.innerHTML = '<article id="hit"><h2>剧透标题</h2></article>';
    expect(scanRoot(document.body, snapshot, 'custom-example').size).toBe(1);
    document.querySelector('#hit')?.classList.remove('wcb-blurred');
    expect(scanRoot(document.body, snapshot, 'custom-example').size).toBe(0);
    expect(scanRoot(document.body, { ...snapshot, version: 2 }, 'custom-example').size).toBe(1);
  });

  it('applies an element rule only on its recorded origin', () => {
    document.body.innerHTML = '<aside class="promo">广告</aside>';
    const elementRule: ElementRule = {
      id: 'element-1', siteId: 'custom-example', originPattern: 'https://example.com/*',
      selectors: ['aside.promo'], fingerprint: { tag: 'aside', stableClasses: ['promo'], ancestorTags: [] }, enabled: true,
    };
    const scoped = { ...snapshot, keywordRules: [], elementRules: [elementRule] };
    expect(scanRoot(document.body, scoped, 'custom-example', undefined, 'https://other.example')).toHaveLength(0);
    expect(scanRoot(document.body, scoped, 'custom-example', undefined, 'https://example.com')).toHaveLength(1);
  });

  it('scans a realistic 600-card feed within the incremental budget', () => {
    document.body.innerHTML = Array.from({ length: 600 }, (_, index) =>
      `<article><h2>${index === 599 ? '末尾剧透' : `普通标题 ${index}`}</h2><p>一段用于模拟中文信息流密度的摘要内容。</p></article>`,
    ).join('');
    const startedAt = performance.now();
    expect(scanRoot(document.body, snapshot, 'custom-example').size).toBe(1);
    expect(performance.now() - startedAt).toBeLessThan(2_500);
  });
});

describe('blur reveal interaction', () => {
  it('consumes the first click to reveal and allows the second click through', () => {
    document.body.innerHTML = '<a id="target" href="https://example.com">剧透</a>';
    const target = document.querySelector<HTMLElement>('#target')!;
    const activated = vi.fn();
    target.addEventListener('click', (event) => {
      event.preventDefault();
      activated();
    });
    applyBlur(target);
    const cleanup = installRevealHandler(document);

    target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(target.classList.contains('wcb-blurred')).toBe(false);
    expect(activated).not.toHaveBeenCalled();

    target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(activated).toHaveBeenCalledOnce();
    cleanup();
  });

  it('clears every extension effect without touching page classes', () => {
    document.body.innerHTML = '<div id="target" class="page-class">text</div>';
    const target = document.querySelector<HTMLElement>('#target')!;
    applyBlur(target);
    clearAllBlur(document);
    expect(target.className).toBe('page-class');
  });
});

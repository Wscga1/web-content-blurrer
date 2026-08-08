import { describe, expect, it, vi } from 'vitest';
import { renderExcludedHost, setAccessModeVisibility } from '../../src/ui/access-mode-view';

describe('access mode view', () => {
  it('shows only the controls for the chosen mode', () => {
    document.body.innerHTML = '<section data-access-selected></section><section data-access-all hidden></section>';
    setAccessModeVisibility(document, 'all');
    expect(document.querySelector<HTMLElement>('[data-access-selected]')!.hidden).toBe(true);
    expect(document.querySelector<HTMLElement>('[data-access-all]')!.hidden).toBe(false);
    setAccessModeVisibility(document, 'selected');
    expect(document.querySelector<HTMLElement>('[data-access-selected]')!.hidden).toBe(false);
  });

  it('renders exclusion text safely and invokes removal', () => {
    const remove = vi.fn();
    const row = renderExcludedHost('<img src=x onerror=alert(1)>', remove);
    expect(row.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(row.querySelector('img')).toBeNull();
    row.querySelector('button')!.click();
    expect(remove).toHaveBeenCalledOnce();
  });
});

import { describe, expect, it, vi } from 'vitest';
import { claimContentRuntime } from '../../src/content/runtime-singleton';

describe('content runtime singleton', () => {
  it('starts only one runtime when the same bundle is injected repeatedly', () => {
    const scope: Record<string, unknown> = {};
    const start = vi.fn();
    expect(claimContentRuntime(scope, start)).toBe(true);
    expect(claimContentRuntime(scope, start)).toBe(false);
    expect(start).toHaveBeenCalledOnce();
  });
});

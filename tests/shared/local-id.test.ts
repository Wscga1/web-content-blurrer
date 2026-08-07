import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLocalId } from '../../src/shared/local-id';

afterEach(() => vi.unstubAllGlobals());

describe('createLocalId', () => {
  it('creates a UUID-shaped local id when randomUUID is unavailable on an HTTP page', () => {
    vi.stubGlobal('crypto', { getRandomValues: (bytes: Uint8Array) => bytes.fill(7) });
    expect(createLocalId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u);
  });
});

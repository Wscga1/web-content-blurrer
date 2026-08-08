import { afterEach } from 'vitest';

afterEach(() => {
  if (typeof document === 'undefined') return;
  document.body.replaceChildren();
  document.head.querySelectorAll('[data-test-style]').forEach((node) => node.remove());
});

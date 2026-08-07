import { afterEach, describe, expect, it, vi } from 'vitest';
import { MutationScheduler } from '../../src/content/mutation-scheduler';

afterEach(() => vi.useRealTimers());

describe('mutation scheduler', () => {
  it('deduplicates nodes and merges rapid additions into one scan', () => {
    vi.useFakeTimers();
    const scans: Node[][] = [];
    const scheduler = new MutationScheduler((nodes) => scans.push(nodes), 20, 200);
    const node = document.createElement('article');
    scheduler.enqueue([node, node]);
    scheduler.enqueue([node]);
    vi.advanceTimersByTime(20);
    expect(scans).toEqual([[node]]);
  });

  it('splits oversized batches and schedules the remainder', () => {
    vi.useFakeTimers();
    const sizes: number[] = [];
    const scheduler = new MutationScheduler((nodes) => sizes.push(nodes.length), 10, 2);
    scheduler.enqueue([document.createElement('p'), document.createElement('p'), document.createElement('p')]);
    vi.advanceTimersByTime(10);
    expect(sizes).toEqual([2]);
    vi.advanceTimersByTime(10);
    expect(sizes).toEqual([2, 1]);
  });
});

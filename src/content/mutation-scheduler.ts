export class MutationScheduler {
  private readonly pending = new Set<Node>();
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly scan: (nodes: Node[]) => void,
    private readonly delay = 80,
    private readonly maxBatch = 200,
  ) {}

  enqueue(nodes: Iterable<Node>): void {
    for (const node of nodes) this.pending.add(node);
    this.schedule();
  }

  clear(): void {
    this.pending.clear();
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
  }

  private schedule(): void {
    if (this.timer || this.pending.size === 0) return;
    this.timer = setTimeout(() => this.flush(), this.delay);
  }

  private flush(): void {
    this.timer = undefined;
    const batch = [...this.pending].slice(0, this.maxBatch);
    batch.forEach((node) => this.pending.delete(node));
    if (batch.length) this.scan(batch);
    this.schedule();
  }
}

export type PreviewState = { status: "pending" } | { status: "ready"; uri: string } | { status: "failed"; error: unknown };
export class PreviewSession<T> {
  readonly items: readonly T[];
  readonly controller = new AbortController();
  private members = new Map<string, T>();
  private states = new Map<string, PreviewState>();
  private owned = new Set<string>();
  private listeners = new Set<() => void>();
  private loads = new Map<string, Promise<void>>();
  private closed = false;
  constructor(
    items: readonly T[],
    readonly key: (item: T) => string,
  ) {
    this.items = Object.freeze([...items]);
    for (const item of this.items) {
      const id = key(item);
      this.members.set(id, item);
      this.states.set(id, { status: "pending" });
    }
  }
  get signal(): AbortSignal {
    return this.controller.signal;
  }
  get(id: string): PreviewState | undefined {
    return this.states.get(id);
  }
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  private emit() {
    for (const listener of this.listeners) listener();
  }
  load(id: string, resolve: (item: T, signal: AbortSignal) => Promise<string | Blob>): Promise<void> {
    if (this.closed || !this.states.has(id) || this.states.get(id)?.status !== "pending") return Promise.resolve();
    const pending = this.loads.get(id);
    if (pending) return pending;
    const item = this.members.get(id)!;
    const run = Promise.resolve()
      .then(() => (this.closed ? undefined : resolve(item, this.signal)))
      .then((value) => {
        if (this.closed || value === undefined) return;
        const uri = typeof value === "string" ? value : URL.createObjectURL(value);
        if (typeof value !== "string") this.owned.add(uri);
        this.states.set(id, { status: "ready", uri });
        this.emit();
      })
      .catch((error) => {
        if (this.closed) return;
        this.states.set(id, { status: "failed", error });
        this.emit();
      });
    this.loads.set(id, run);
    return run;
  }
  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.controller.abort();
    for (const uri of this.owned) URL.revokeObjectURL(uri);
    this.owned.clear();
    this.listeners.clear();
    this.loads.clear();
  }
  dispose(): void {
    this.close();
  }
}

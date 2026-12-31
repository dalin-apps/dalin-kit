export class PreviewSession {
    key;
    items;
    controller = new AbortController();
    members = new Map();
    states = new Map();
    owned = new Set();
    listeners = new Set();
    loads = new Map();
    closed = false;
    constructor(items, key) {
        this.key = key;
        this.items = Object.freeze([...items]);
        for (const item of this.items) {
            const id = key(item);
            this.members.set(id, item);
            this.states.set(id, { status: "pending" });
        }
    }
    get signal() {
        return this.controller.signal;
    }
    get(id) {
        return this.states.get(id);
    }
    subscribe = (listener) => {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    };
    emit() {
        for (const listener of this.listeners)
            listener();
    }
    load(id, resolve) {
        if (this.closed || !this.states.has(id) || this.states.get(id)?.status !== "pending")
            return Promise.resolve();
        const pending = this.loads.get(id);
        if (pending)
            return pending;
        const item = this.members.get(id);
        const run = Promise.resolve()
            .then(() => (this.closed ? undefined : resolve(item, this.signal)))
            .then((value) => {
            if (this.closed || value === undefined)
                return;
            const uri = typeof value === "string" ? value : URL.createObjectURL(value);
            if (typeof value !== "string")
                this.owned.add(uri);
            this.states.set(id, { status: "ready", uri });
            this.emit();
        })
            .catch((error) => {
            if (this.closed)
                return;
            this.states.set(id, { status: "failed", error });
            this.emit();
        });
        this.loads.set(id, run);
        return run;
    }
    close() {
        if (this.closed)
            return;
        this.closed = true;
        this.controller.abort();
        for (const uri of this.owned)
            URL.revokeObjectURL(uri);
        this.owned.clear();
        this.listeners.clear();
        this.loads.clear();
    }
    dispose() {
        this.close();
    }
}
//# sourceMappingURL=preview-session.js.map
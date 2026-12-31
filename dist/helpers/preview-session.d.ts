export type PreviewState = {
    status: "pending";
} | {
    status: "ready";
    uri: string;
} | {
    status: "failed";
    error: unknown;
};
export declare class PreviewSession<T> {
    readonly key: (item: T) => string;
    readonly items: readonly T[];
    readonly controller: AbortController;
    private members;
    private states;
    private owned;
    private listeners;
    private loads;
    private closed;
    constructor(items: readonly T[], key: (item: T) => string);
    get signal(): AbortSignal;
    get(id: string): PreviewState | undefined;
    subscribe: (listener: () => void) => (() => void);
    private emit;
    load(id: string, resolve: (item: T, signal: AbortSignal) => Promise<string | Blob>): Promise<void>;
    close(): void;
    dispose(): void;
}
//# sourceMappingURL=preview-session.d.ts.map
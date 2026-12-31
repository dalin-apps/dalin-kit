export type LiveRegion = ReturnType<typeof createLiveRegion>;
export declare function createLiveRegion(clearAfterMs?: number): {
    attach: (node: HTMLElement | null) => void;
    regionRef: (node: HTMLElement | null) => void;
    clear: () => void;
    dispose: () => void;
    announce(text: string): void;
};
export declare function useLiveRegion(): LiveRegion;
//# sourceMappingURL=live-region.d.ts.map
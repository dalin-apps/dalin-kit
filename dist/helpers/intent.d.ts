export declare function useDelayedStatus(busy: boolean, delayMs?: number, minimumMs?: number): boolean;
export declare function useIntentTarget<T>(isListed: (target: T) => boolean, delayMs?: number): readonly [(T & ({} | undefined)) | null, (next: T | null) => void];
//# sourceMappingURL=intent.d.ts.map
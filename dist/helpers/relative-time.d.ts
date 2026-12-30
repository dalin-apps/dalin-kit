export declare function useNowMinute(): number;
export declare function useNowSecond(): number;
export type RelativeTimeState = {
    status: "missing";
} | {
    status: "invalid";
} | {
    status: "relative";
    value: number;
    unit: Intl.RelativeTimeFormatUnit;
    text: string;
};
export declare function useRelativeTimeState(date: string | number | Date | null, locale?: string): RelativeTimeState;
//# sourceMappingURL=relative-time.d.ts.map
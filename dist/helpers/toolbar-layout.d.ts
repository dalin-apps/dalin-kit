export type ToolbarMode = "label" | "icon" | "overflow";
export type ToolbarLayoutItem = {
    id: string;
    labelWidth: number;
    iconWidth: number;
    priority?: number;
    required?: boolean;
};
export type ToolbarLayoutOptions = {
    gap?: number;
    overflowWidth?: number;
    hysteresis?: number;
    previous?: ReadonlyMap<string, ToolbarMode>;
};
export declare function resolveToolbarLayout(items: readonly ToolbarLayoutItem[], availableWidth: number, options?: ToolbarLayoutOptions): Map<string, ToolbarMode>;
//# sourceMappingURL=toolbar-layout.d.ts.map
import type { ComponentProps, ReactNode } from "react";
export type ContextChipKind = "file" | "pdf" | "note" | "event" | "todo" | "link";
export type ContextChipProps = Omit<ComponentProps<"button">, "children"> & {
    label: string;
    icon?: ReactNode;
    kind?: ContextChipKind;
    state?: "ready" | "pending" | "invalid";
};
export declare function ContextChip({ label, icon, kind, state, className, ...props }: ContextChipProps): import("react").JSX.Element;
//# sourceMappingURL=context-chip.d.ts.map
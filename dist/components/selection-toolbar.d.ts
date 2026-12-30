import { type ComponentProps, type RefObject } from "react";
export type SelectionToolbarProps = ComponentProps<"div"> & {
    containerRef: RefObject<HTMLElement | null>;
    gap?: number;
};
export declare function SelectionToolbar({ containerRef, gap, className, children, onMouseDown, style, ...props }: SelectionToolbarProps): import("react").ReactPortal | null;
//# sourceMappingURL=selection-toolbar.d.ts.map
import { type ComponentProps } from "react";
export type ClosingPositionerProps = ComponentProps<"div"> & {
    open: boolean;
    onPlaced?: () => void;
};
export declare function ClosingPositioner({ open, style, onPlaced, ...props }: ClosingPositionerProps): import("react").JSX.Element;
export declare function renderClosingPositioner(props: ComponentProps<"div">, state: {
    open: boolean;
}): import("react").JSX.Element;
//# sourceMappingURL=closing-positioner.d.ts.map
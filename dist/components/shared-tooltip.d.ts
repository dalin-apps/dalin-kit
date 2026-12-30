import { type ComponentProps, type ReactElement, type ReactNode } from "react";
type Content = {
    content: ReactNode;
    side?: "top" | "bottom" | "left" | "right";
    align?: "start" | "center" | "end";
    sideOffset?: number;
    hoverable?: boolean;
    holdPositionOnExit?: boolean;
    className?: string;
};
export type SharedTooltipProviderProps = {
    children?: ReactNode;
    delay?: number;
};
export declare function SharedTooltipProvider({ children, delay }: SharedTooltipProviderProps): import("react").JSX.Element;
export type SharedTooltipProps = Content & {
    children: ReactElement;
    disabled?: boolean;
    focusIsRestored?: boolean | (() => boolean);
};
export declare function SharedTooltip({ children, disabled, focusIsRestored, ...content }: SharedTooltipProps): ReactElement<import("react").DetailedHTMLProps<import("react").ButtonHTMLAttributes<HTMLButtonElement>, HTMLButtonElement>, string | import("react").JSXElementConstructor<any>>;
export declare const SharedTooltipTrigger: typeof SharedTooltip;
export type TooltipScrollDismissAreaProps = ComponentProps<"div"> & {
    holdPositionOnExit?: boolean;
};
export declare function TooltipScrollDismissArea({ holdPositionOnExit, onScrollCapture, ...props }: TooltipScrollDismissAreaProps): import("react").JSX.Element;
export {};
//# sourceMappingURL=shared-tooltip.d.ts.map
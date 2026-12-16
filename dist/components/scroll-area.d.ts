import { ScrollArea as Area } from "@base-ui/react/scroll-area";
import type { CSSProperties, Ref } from "react";
export type ScrollAreaProps = Area.Root.Props & {
    viewport?: Area.Viewport.Props["render"];
    contentClassName?: string;
    viewportRef?: Ref<HTMLDivElement>;
    viewportStyle?: CSSProperties;
    viewportTabIndex?: number;
};
export declare function ScrollArea({ children, viewport, contentClassName, viewportRef, viewportStyle, viewportTabIndex, ...props }: ScrollAreaProps): import("react").JSX.Element;
//# sourceMappingURL=scroll-area.d.ts.map
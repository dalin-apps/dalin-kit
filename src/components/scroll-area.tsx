"use client";

import { ScrollArea as Area } from "@base-ui/react/scroll-area";
import type { CSSProperties, Ref } from "react";

export type ScrollAreaProps = Area.Root.Props & {
  viewport?: Area.Viewport.Props["render"];
  contentClassName?: string;
  viewportRef?: Ref<HTMLDivElement>;
  viewportStyle?: CSSProperties;
  viewportTabIndex?: number;
};

export function ScrollArea({
  children,
  viewport,
  contentClassName,
  viewportRef,
  viewportStyle,
  viewportTabIndex,
  ...props
}: ScrollAreaProps) {
  return (
    <Area.Root data-slot="scroll-area" data-dl-scroll-area="" {...props}>
      <Area.Viewport
        data-slot="scroll-area-viewport"
        render={viewport}
        ref={viewportRef}
        style={viewportStyle}
        tabIndex={viewportTabIndex}
      >
        <Area.Content className={contentClassName} data-slot="scroll-area-content" style={{ minWidth: 0 }}>
          {children}
        </Area.Content>
      </Area.Viewport>
      <Area.Scrollbar data-slot="scroll-area-scrollbar">
        <Area.Thumb data-slot="scroll-area-thumb" />
      </Area.Scrollbar>
      <Area.Scrollbar orientation="horizontal" data-slot="scroll-area-scrollbar">
        <Area.Thumb data-slot="scroll-area-thumb" />
      </Area.Scrollbar>
      <Area.Corner />
    </Area.Root>
  );
}

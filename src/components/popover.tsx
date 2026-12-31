"use client";

import type { ReactNode } from "react";
import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { QuietReturn } from "../helpers/quiet-return.js";
import { withClass } from "./cx.js";
import { ARROW_OFFSET_PX, PLAIN_OFFSET_PX } from "./menu.js";
import { renderClosingPositioner } from "./closing-positioner.js";
import { PopupActionsProvider, usePopupActionsRef, ignoreHeldEscape, renderRetainedPopup } from "./open-popups.js";
import { usePoint } from "./point.js";

/**
 * The family's popover: shadcn's Base UI popover on the same frosted surface
 * as the menu, with the same frosted point at its control. It holds whatever the app
 * puts in it, 12px in; the width is the app's.
 *
 *   <Popover>
 *     <PopoverTrigger>Share</PopoverTrigger>
 *     <PopoverContent style={{ width: 288 }}>
 *       <PopoverTitle>Share this page</PopoverTitle>
 *       <PopoverDescription>Anyone with the link can read it.</PopoverDescription>
 *     </PopoverContent>
 *   </Popover>
 */
export function Popover(props: PopoverPrimitive.Root.Props): ReactNode {
  const actionsRef = usePopupActionsRef(props.actionsRef);
  return (
    <PopupActionsProvider value={actionsRef}>
      <PopoverPrimitive.Root {...props} actionsRef={actionsRef} onOpenChange={ignoreHeldEscape(props.onOpenChange)} />
    </PopupActionsProvider>
  );
}

export function PopoverTrigger(props: PopoverPrimitive.Trigger.Props): ReactNode {
  return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />;
}

export type PopoverContentProps = PopoverPrimitive.Popup.Props &
  Pick<
    PopoverPrimitive.Positioner.Props,
    "align" | "alignOffset" | "side" | "sideOffset" | "anchor" | "collisionPadding"
  > & {
    /** Whether the popover points at its control with an arrow. On by default. */
    arrow?: boolean;
  };

export function PopoverContent({
  align = "center",
  alignOffset = 0,
  side = "bottom",
  sideOffset,
  anchor,
  collisionPadding = 8,
  arrow = true,
  className,
  children,
  ...props
}: PopoverContentProps): ReactNode {
  const point = usePoint();
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Positioner
        render={renderClosingPositioner}
        className="dl-menu-positioner"
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset ?? (arrow ? ARROW_OFFSET_PX : PLAIN_OFFSET_PX)}
        anchor={anchor}
        collisionPadding={collisionPadding}
      >
        {arrow ? <PopoverPrimitive.Arrow ref={point} className="dl-point" /> : null}
        {arrow ? <div className="dl-point-glass" aria-hidden /> : null}
        <PopoverPrimitive.Popup
          data-slot="popover-content"
          className={withClass(arrow ? "dl-popover dl-pointed" : "dl-popover", className)}
          {...props}
          render={props.render ?? renderRetainedPopup}
        >
          <QuietReturn />
          {children}
        </PopoverPrimitive.Popup>
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  );
}

export function PopoverTitle({ className, ...props }: PopoverPrimitive.Title.Props): ReactNode {
  return <PopoverPrimitive.Title data-slot="popover-title" className={withClass("dl-popover-title", className)} {...props} />;
}

export function PopoverDescription({ className, ...props }: PopoverPrimitive.Description.Props): ReactNode {
  return (
    <PopoverPrimitive.Description
      data-slot="popover-description"
      className={withClass("dl-popover-description", className)}
      {...props}
    />
  );
}

export function PopoverClose(props: PopoverPrimitive.Close.Props): ReactNode {
  return <PopoverPrimitive.Close data-slot="popover-close" {...props} />;
}

"use client";
import { useLayoutEffect, useState, type ComponentProps, type CSSProperties } from "react";
const PLACEMENT_KEYS = ["position", "top", "right", "bottom", "left", "transform"] as const;
type Placement = Pick<CSSProperties, (typeof PLACEMENT_KEYS)[number]>;
export type ClosingPositionerProps = ComponentProps<"div"> & { open: boolean; onPlaced?: () => void };
export function ClosingPositioner({ open, style, onPlaced, ...props }: ClosingPositionerProps) {
  const [placement, setPlacement] = useState<Placement>({});
  if (open && style && PLACEMENT_KEYS.some((key) => style[key] !== placement[key])) {
    const { position, top, right, bottom, left, transform } = style;
    setPlacement({ position, top, right, bottom, left, transform });
  }
  useLayoutEffect(() => {
    onPlaced?.();
  });
  return <div {...props} style={open ? style : { ...style, ...placement }} />;
}
export function renderClosingPositioner(props: ComponentProps<"div">, state: { open: boolean }) {
  return <ClosingPositioner {...props} open={state.open} />;
}

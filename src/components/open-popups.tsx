"use client";
import { createContext, useContext, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode, type RefObject } from "react";
type PopupActions = { close: () => void };
const popups = new Map<RefObject<PopupActions | null>, number>();
export const PopupActionsProvider = createContext<RefObject<PopupActions | null> | null>(null);
export function usePopupActionsRef<T extends PopupActions>(passed?: RefObject<T | null>): RefObject<T | null> {
  const local = useRef<T | null>(null);
  return passed ?? local;
}
export function closeOpenPopups(): void {
  for (const actions of [...popups.keys()]) actions.current?.close();
}
export function OpenPopupRegistration({ open = true }: { open?: boolean }) {
  const actions = useContext(PopupActionsProvider);
  useLayoutEffect(() => {
    if (!open || !actions) return;
    popups.set(actions, (popups.get(actions) ?? 0) + 1);
    return () => {
      const count = popups.get(actions) ?? 0;
      if (count <= 1) popups.delete(actions);
      else popups.set(actions, count - 1);
    };
  }, [actions, open]);
  return null;
}
export function RetainedWhileClosed({ open, children }: { open: boolean; children: ReactNode }): ReactNode {
  const [retained, setRetained] = useState(children);
  if (open && retained !== children) setRetained(children);
  return open ? children : retained;
}
export function renderRetainedPopup(props: ComponentProps<"div">, state: { open: boolean }) {
  return (
    <div {...props}>
      <OpenPopupRegistration open={state.open} />
      <RetainedWhileClosed open={state.open}>{props.children}</RetainedWhileClosed>
    </div>
  );
}
type EscapeDetails = { reason: string; event?: Event; cancel: () => void };
export function ignoreHeldEscape<D extends EscapeDetails>(
  onOpenChange?: (open: boolean, details: D) => void,
): (open: boolean, details: D) => void {
  return (open, details) => {
    const event = details.event as KeyboardEvent | undefined;
    if (!open && details.reason === "escape-key" && (event?.repeat || event?.isComposing || event?.keyCode === 229)) {
      details.cancel();
      return;
    }
    onOpenChange?.(open, details);
  };
}

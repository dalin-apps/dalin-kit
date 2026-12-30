"use client";
import {
  cloneElement,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
  type Ref,
  type PointerEvent as ReactPointerEvent,
  type FocusEvent as ReactFocusEvent,
} from "react";
import { Tooltip } from "@base-ui/react/tooltip";
import { TIP_DELAY_MS, TIP_GROUP_MS } from "../helpers/tip-delay.js";
import { startedFromKeyboard } from "../helpers/input-modality.js";
import { trackSafePolygon } from "../helpers/safe-polygon.js";
import { renderClosingPositioner } from "./closing-positioner.js";
import { usePoint } from "./point.js";
import { cx } from "./cx.js";
type Content = {
  content: ReactNode;
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
  sideOffset?: number;
  hoverable?: boolean;
  holdPositionOnExit?: boolean;
  className?: string;
};
type Active = Content & { anchor: HTMLElement; rect: DOMRect; open: boolean };
type Api = {
  id: string;
  refresh: (anchor: HTMLElement, content: Content) => void;
  hover: (anchor: HTMLElement, content: Content) => void;
  show: (anchor: HTMLElement, content: Content) => void;
  leave: (anchor: HTMLElement, event: ReactPointerEvent<HTMLElement>) => void;
  hide: (anchor?: HTMLElement) => void;
  release: (anchor: HTMLElement) => void;
};
const Context = createContext<Api | null>(null);
const HoldContext = createContext(false);
export type SharedTooltipProviderProps = { children?: ReactNode; delay?: number };
export function SharedTooltipProvider({ children, delay = TIP_DELAY_MS }: SharedTooltipProviderProps) {
  const id = useId();
  const [active, setActive] = useState<Active | null>(null);
  const live = useRef(active);
  live.current = active;
  const pending = useRef<HTMLElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastClose = useRef(-Infinity);
  const popup = useRef<HTMLDivElement | null>(null);
  const polygon = useRef<ReturnType<typeof trackSafePolygon> | null>(null);
  const point = usePoint();
  const cancel = useCallback(() => {
    clearTimeout(timer.current);
    pending.current = null;
    polygon.current?.stop();
    polygon.current = null;
  }, []);
  const hide = useCallback(
    (anchor?: HTMLElement) => {
      if (anchor && live.current?.anchor !== anchor && pending.current !== anchor) return;
      cancel();
      lastClose.current = Date.now();
      setActive((previous) => (previous ? { ...previous, open: false } : null));
    },
    [cancel],
  );
  const show = useCallback(
    (anchor: HTMLElement, content: Content) => {
      cancel();
      if (!anchor.isConnected) return;
      setActive({ ...content, anchor, rect: anchor.getBoundingClientRect(), open: true });
    },
    [cancel],
  );
  const hover = useCallback(
    (anchor: HTMLElement, content: Content) => {
      cancel();
      pending.current = anchor;
      const warm = live.current?.open || Date.now() - lastClose.current < TIP_GROUP_MS;
      timer.current = setTimeout(() => show(anchor, content), warm ? 0 : delay);
    },
    [cancel, delay, show],
  );
  const leave = useCallback(
    (anchor: HTMLElement, event: ReactPointerEvent<HTMLElement>) => {
      if (live.current?.anchor !== anchor || !live.current.open || !live.current.hoverable || !popup.current) {
        hide(anchor);
        return;
      }
      cancel();
      const side = popup.current.dataset.side ?? live.current.side ?? "top";
      polygon.current = trackSafePolygon({
        reference: anchor,
        floating: popup.current,
        side: side as NonNullable<Content["side"]>,
        origin: { x: event.clientX, y: event.clientY },
        leaveEvent: event,
        onClose: () => hide(anchor),
      });
    },
    [cancel, hide],
  );
  useEffect(() => {
    const dismiss = () => hide();
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") hide();
    };
    window.addEventListener("scroll", dismiss, true);
    window.addEventListener("blur", dismiss);
    window.addEventListener("keydown", key);
    return () => {
      cancel();
      window.removeEventListener("scroll", dismiss, true);
      window.removeEventListener("blur", dismiss);
      window.removeEventListener("keydown", key);
    };
  }, [hide, cancel]);
  useLayoutEffect(() => {
    if (!active?.open) return;
    const anchor = active.anchor;
    const existing = (anchor.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean);
    anchor.setAttribute("aria-describedby", [...new Set([...existing, id])].join(" "));
    return () => {
      const remaining = (anchor.getAttribute("aria-describedby") ?? "").split(/\s+/).filter((value) => value && value !== id);
      if (remaining.length) anchor.setAttribute("aria-describedby", remaining.join(" "));
      else anchor.removeAttribute("aria-describedby");
    };
  }, [active?.anchor, active?.open, id]);
  const refresh = useCallback((anchor: HTMLElement, content: Content) => {
    setActive((previous) => {
      if (!previous?.open || previous.anchor !== anchor) return previous;
      const changed = (Object.keys(content) as (keyof Content)[]).some((key) => previous[key] !== content[key]);
      return changed ? { ...previous, ...content } : previous;
    });
  }, []);
  const api: Api = { id, show, hover, leave, hide, release: hide, refresh };
  const anchor = active?.holdPositionOnExit && !active.open ? { getBoundingClientRect: () => active.rect } : active?.anchor;
  return (
    <Context.Provider value={api}>
      {children}
      <Tooltip.Root
        open={active?.open ?? false}
        onOpenChange={(next) => {
          if (!next) hide();
        }}
        disableHoverablePopup={false}
      >
        <Tooltip.Portal>
          <Tooltip.Positioner
            anchor={anchor}
            side={active?.side ?? "top"}
            align={active?.align ?? "center"}
            sideOffset={active?.sideOffset ?? 10}
            collisionPadding={8}
            className="dl-menu-positioner"
            render={active?.holdPositionOnExit ? renderClosingPositioner : undefined}
          >
            <Tooltip.Arrow ref={point} className="dl-point" />
            <div className="dl-point-glass" aria-hidden />
            <Tooltip.Popup
              ref={popup}
              role="tooltip"
              id={id}
              className={cx("dl-tooltip dl-pointed", active?.className)}
              onPointerEnter={cancel}
              onPointerLeave={() => hide()}
            >
              {active?.content}
            </Tooltip.Popup>
          </Tooltip.Positioner>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Context.Provider>
  );
}
export type SharedTooltipProps = Content & { children: ReactElement; disabled?: boolean; focusIsRestored?: boolean | (() => boolean) };
export function SharedTooltip({ children, disabled, focusIsRestored = false, ...content }: SharedTooltipProps) {
  const api = useContext(Context);
  if (!api) throw new Error("SharedTooltip requires SharedTooltipProvider.");
  const inheritedHold = useContext(HoldContext);
  const entered = useRef(false);
  const moved = useRef(false);
  const node = useRef<HTMLElement | null>(null);
  const child = children as ReactElement<ComponentProps<"button">>;
  const apiRef = useRef(api);
  apiRef.current = api;
  useEffect(() => {
    const anchor = node.current;
    return () => {
      if (anchor) apiRef.current.release(anchor);
    };
  }, []);
  const ref = useCallback((element: HTMLElement | null) => {
    node.current = element;
  }, []);
  const originalRef = child.props.ref as Ref<HTMLElement> | undefined;
  const mergedRef = useCallback(
    (element: HTMLElement | null) => {
      ref(element);
      if (typeof originalRef === "function") return originalRef(element);
      if (originalRef) originalRef.current = element;
    },
    [ref, originalRef],
  );
  const own = { ...content, holdPositionOnExit: content.holdPositionOnExit ?? inheritedHold };
  useLayoutEffect(() => {
    if (!node.current) return;
    if (disabled) apiRef.current.hide(node.current);
    else apiRef.current.refresh(node.current, own);
  }, [
    disabled,
    content.content,
    content.side,
    content.align,
    content.sideOffset,
    content.hoverable,
    content.holdPositionOnExit,
    content.className,
    inheritedHold,
  ]);
  return cloneElement(child, {
    ref: mergedRef,
    onPointerEnter(event) {
      child.props.onPointerEnter?.(event);
      entered.current = true;
      moved.current = false;
    },
    onPointerMove(event) {
      child.props.onPointerMove?.(event);
      if (!disabled && !event.defaultPrevented && entered.current && !moved.current && event.pointerType !== "touch") {
        moved.current = true;
        api.hover(event.currentTarget, own);
      }
    },
    onPointerLeave(event) {
      child.props.onPointerLeave?.(event);
      entered.current = false;
      moved.current = false;
      api.leave(event.currentTarget, event);
    },
    onFocus(event: ReactFocusEvent<HTMLButtonElement>) {
      child.props.onFocus?.(event);
      const restored = typeof focusIsRestored === "function" ? focusIsRestored() : focusIsRestored;
      if (!disabled && !restored && !event.defaultPrevented && startedFromKeyboard()) api.show(event.currentTarget, own);
    },
    onBlur(event) {
      child.props.onBlur?.(event);
      api.hide(event.currentTarget);
    },
    onPointerDown(event) {
      child.props.onPointerDown?.(event);
      api.hide(event.currentTarget);
    },
  });
}
export const SharedTooltipTrigger = SharedTooltip;
export type TooltipScrollDismissAreaProps = ComponentProps<"div"> & { holdPositionOnExit?: boolean };
export function TooltipScrollDismissArea({ holdPositionOnExit = false, onScrollCapture, ...props }: TooltipScrollDismissAreaProps) {
  const api = useContext(Context);
  return (
    <HoldContext.Provider value={holdPositionOnExit}>
      <div
        {...props}
        onScrollCapture={(event) => {
          onScrollCapture?.(event);
          api?.hide();
        }}
      />
    </HoldContext.Provider>
  );
}

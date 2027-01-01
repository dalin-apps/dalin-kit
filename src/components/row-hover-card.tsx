"use client";
/**
 * One hover card for a whole list of rows (0.39), lifted from calendar's
 * event hover card, with T3 Code's ThreadHoverCard for what a row's card
 * holds. Resting the pointer on a row for the first wait (800ms by
 * default, the tooltip's) shows the card beside it, with a 150ms entrance.
 * Moving straight to a neighbour swaps the card in place at once, with no
 * entrance. A press, a scroll or Escape puts it away.
 *
 * The card is one mounted element: a neighbour changes its words, moves it
 * and re-points its arrow. Rows report hover to a small store outside
 * React, so pointing down a list re-renders only the card.
 */
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ROW_HOVER_DELAY_MS, ROW_HOVER_FADE_MS, hoverOpening, placeHoverCard, type Box, type HoverPlacement } from "./row-hover-place.js";

type Shown<T> = { item: T; rect: DOMRect; warm: boolean };

export type RowHoverCardSource<T> = {
  /** Handlers for a row: spread them on the row's element. */
  rowProps: (item: T) => { onPointerEnter: (event: PointerEvent<HTMLElement>) => void; onPointerLeave: () => void };
  /** Schedules the card for `item`, measured on `el` when it opens. */
  show: (item: T, el: HTMLElement) => void;
  /** Hides the card, keeping the warm handoff to a neighbour. */
  hide: () => void;
  /** Hides the card with no handoff: a press, a scroll, Escape. */
  dismiss: () => void;
  subscribe: (listener: () => void) => () => void;
  get: () => Shown<T> | null;
};

export type RowHoverCardOptions<T> = {
  /** The first card's wait. 800ms, the tooltip's, unless the app has picked its own (calendar keeps 600). */
  delayMs?: number;
  /** Whether a row gets a card at all, read when the pointer arrives: a setting, or a row with nothing more to say. */
  enabled?: (item: T) => boolean;
};

/** A store for one list's card. Make it once, outside render, or in a `useState` initializer. */
export function createRowHoverCard<T>({ delayMs = ROW_HOVER_DELAY_MS, enabled }: RowHoverCardOptions<T> = {}): RowHoverCardSource<T> {
  let shown: Shown<T> | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let leftAt = -Infinity;
  const listeners = new Set<() => void>();
  const emit = (next: Shown<T> | null) => {
    shown = next;
    for (const listener of listeners) listener();
  };
  const show = (item: T, el: HTMLElement) => {
    clearTimeout(timer);
    if (enabled && !enabled(item)) return;
    const { waitMs, warm } = hoverOpening(performance.now() - leftAt, delayMs);
    // Measured on open, not on enter: the list can move in the wait.
    const open = () => {
      if (el.isConnected) emit({ item, rect: el.getBoundingClientRect(), warm });
    };
    if (warm) open();
    else timer = setTimeout(open, waitMs);
  };
  const hide = () => {
    clearTimeout(timer);
    if (!shown) return;
    leftAt = performance.now();
    emit(null);
  };
  return {
    show,
    hide,
    dismiss: () => {
      hide();
      leftAt = -Infinity;
    },
    rowProps: (item) => ({
      onPointerEnter: (event) => {
        // A mouse at rest only: not a touch, and not a drag passing over.
        if (event.pointerType === "mouse" && event.buttons === 0) show(item, event.currentTarget);
      },
      onPointerLeave: hide,
    }),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    get: () => shown,
  };
}

/**
 * The card for a list. `children` draws the card's body for a row, with
 * `.dl-hover-card-title` and `.dl-hover-card-line` for calendar's
 * spacing. `keepClear` names what the card shouldn't cover, read on open.
 */
export function RowHoverCard<T>({
  source,
  children,
  keepClear,
  minLeft,
  className,
}: {
  source: RowHoverCardSource<T>;
  children: (item: T) => ReactNode;
  keepClear?: () => Box[];
  minLeft?: number;
  className?: string;
}): ReactNode {
  const current = useSyncExternalStore(source.subscribe, source.get, () => null);
  // The last card shown, kept drawn through its exit.
  const [last, setLast] = useState<Shown<T> | null>(null);
  if (current && current !== last) setLast(current);
  const closing = !current && last !== null;
  useEffect(() => {
    if (!closing) return;
    const t = setTimeout(() => setLast(null), ROW_HOVER_FADE_MS + 10);
    return () => clearTimeout(t);
  }, [closing]);

  // A press starts a click or a drag, and a scroll moves the row out from
  // under the card. Escape hides it and stays on its way to anyone else.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") source.dismiss();
    };
    window.addEventListener("pointerdown", source.dismiss, true);
    window.addEventListener("scroll", source.dismiss, { capture: true, passive: true });
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", source.dismiss, true);
      window.removeEventListener("scroll", source.dismiss, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [source]);

  const card = current ?? last;
  if (!card || typeof document === "undefined") return null;
  return createPortal(
    <CardBody rect={card.rect} entering={!card.warm && !closing} closing={closing} keepClear={keepClear} minLeft={minLeft} className={className}>
      {children(card.item)}
    </CardBody>,
    document.body,
  );
}

function CardBody({
  rect,
  entering,
  closing,
  keepClear,
  minLeft,
  className,
  children,
}: {
  rect: DOMRect;
  entering: boolean;
  closing: boolean;
  keepClear?: () => Box[];
  minLeft?: number;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<HoverPlacement | null>(null);
  useLayoutEffect(() => {
    const node = ref.current;
    setPos(
      placeHoverCard({
        row: rect,
        width: node?.offsetWidth ?? 260,
        height: node?.offsetHeight ?? 80,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        keepClear: keepClear?.(),
        minLeft,
      }),
    );
  }, [rect, keepClear, minLeft]);
  const style: CSSProperties = pos ? ({ left: pos.left, top: pos.top, "--dl-hover-arrow-y": `${pos.arrowY}px` } as CSSProperties) : { left: 0, top: 0, visibility: "hidden" };
  return (
    <div
      ref={ref}
      className={className ? `dl-hover-card ${className}` : "dl-hover-card"}
      role="tooltip"
      data-side={pos?.side}
      data-enter={entering ? "" : undefined}
      data-closing={closing ? "" : undefined}
      style={style}
    >
      {children}
      <span className="dl-hover-card-arrow" aria-hidden="true" />
    </div>
  );
}

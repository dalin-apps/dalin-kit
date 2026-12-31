"use client";
import { type PointerEvent, type RefObject, useLayoutEffect, useRef, useState } from "react";

export interface ResizeBounds {
  readonly min: number;
  readonly max: number;
}

export interface ResizeSession {
  width: number;
  edge: "left" | "right";
  /** The first `resize` argument is clamped; the second retains pointer intent. */
  bounds: ResizeBounds;
  resize: (width: number, rawWidth: number) => number;
  cancelOnInterrupt?: boolean;
  finish: (width: number, moved: boolean) => void;
  cleanup?: (committed: boolean) => void;
}

function clampToBounds(width: number, bounds: ResizeBounds): number {
  return Math.max(bounds.min, Math.min(bounds.max, width));
}

interface ActiveDrag<T extends HTMLElement> {
  session: ResizeSession;
  target: T;
  pointerId: number;
  pointerType: string;
  startX: number;
  pendingX: number;
  width: number;
  moved: boolean;
  frame: number | null;
  onBlur: () => void;
  cursor: string;
  userSelect: string;
}

export function createResizeDrag<T extends HTMLElement>() {
  let drag: ActiveDrag<T> | null = null;

  const flush = () => {
    const active = drag;
    if (!active) return;
    const delta = (active.pendingX - active.startX) * (active.session.edge === "left" ? -1 : 1);
    if (Math.abs(delta) > 2) active.moved = true;
    const rawWidth = active.session.width + delta;
    active.width = active.session.resize(clampToBounds(rawWidth, active.session.bounds), rawWidth);
  };

  const finish = (commit: boolean) => {
    const active = drag;
    if (!active) return;
    if (active.frame !== null) cancelAnimationFrame(active.frame);
    // The handle's own window: a thread pop-out is another one.
    const doc = active.target.ownerDocument;
    doc.defaultView?.removeEventListener("blur", active.onBlur);
    if (commit) flush();
    // Release can synchronously dispatch lostpointercapture.
    drag = null;
    try {
      if (active.target.hasPointerCapture(active.pointerId)) {
        active.target.releasePointerCapture(active.pointerId);
      }
    } catch {}
    doc.body.style.cursor = active.cursor;
    doc.body.style.userSelect = active.userSelect;
    active.session.cleanup?.(commit);
    if (commit) active.session.finish(active.width, active.moved);
  };

  const end = (event: PointerEvent<T>, usePosition: boolean) => {
    const active = drag;
    if (!active || active.pointerId !== event.pointerId) return;
    event.preventDefault();
    if (usePosition) active.pendingX = event.clientX;
    finish(usePosition || !active.session.cancelOnInterrupt);
  };

  return {
    ref: (node: T | null) => (node === null ? undefined : () => finish(false)),
    cancel: () => finish(false),
    refresh(bounds?: ResizeBounds) {
      if (!drag) return;
      if (bounds) drag.session.bounds = bounds;
      flush();
    },
    begin(event: PointerEvent<T>, start: (event: PointerEvent<T>) => ResizeSession | null) {
      if (event.button !== 0 || drag) return;
      const session = start(event);
      if (!session) return;
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        session.cleanup?.(false);
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      const onBlur = () => finish(!session.cancelOnInterrupt);
      const doc = event.currentTarget.ownerDocument;
      doc.defaultView?.addEventListener("blur", onBlur);
      drag = {
        session,
        target: event.currentTarget,
        pointerId: event.pointerId,
        pointerType: event.pointerType,
        startX: event.clientX,
        pendingX: event.clientX,
        width: session.width,
        moved: false,
        frame: null,
        onBlur,
        cursor: doc.body.style.cursor,
        userSelect: doc.body.style.userSelect,
      };
      doc.body.style.cursor = "col-resize";
      doc.body.style.userSelect = "none";
    },
    onPointerMove(event: PointerEvent<T>) {
      const active = drag;
      if (!active || active.pointerId !== event.pointerId) return;
      event.preventDefault();
      active.pendingX = event.clientX;
      if (Math.abs(event.clientX - active.startX) > 2) active.moved = true;
      if (active.frame !== null) return;
      active.frame = requestAnimationFrame(() => {
        active.frame = null;
        flush();
      });
    },
    onPointerUp: (event: PointerEvent<T>) => end(event, true),
    onPointerCancel: (event: PointerEvent<T>) => end(event, false),
    onLostPointerCapture: (event: PointerEvent<T>) => end(event, false),
  };
}

/**
 * A pointer drag that resizes along one edge. The session `start` returns owns
 * everything the drag needs, so options read at pointer-down hold for the whole
 * drag. Attach `ref` to the handle so unmounting it abandons the drag.
 */
export function useResizeDrag<T extends HTMLElement>(start: (event: PointerEvent<T>) => ResizeSession | null) {
  // Created once: `ref` must keep its identity, or a re-render mid-drag would run its cleanup.
  const [drag] = useState(createResizeDrag<T>);
  const { begin, ...rest } = drag;
  return { ...rest, onPointerDown: (event: PointerEvent<T>) => begin(event, start) };
}

export type ResizableWidthOptions = {
  elementRef: RefObject<HTMLElement | null>;
  width: number;
  min?: number;
  max?: number;
  viewportMargin?: number;
  edge?: "left" | "right";
  onCommit: (width: number) => void;
};
export function useResizableWidth({
  elementRef,
  width,
  min = 160,
  max = Infinity,
  viewportMargin = 80,
  edge = "right",
  onCommit,
}: ResizableWidthOptions) {
  const wanted = useRef(width);
  const overshoot = useRef(0);
  const bounds = () => ({
    min: Math.min(min, Math.max(0, window.innerWidth - viewportMargin)),
    max: Math.max(0, Math.min(max, window.innerWidth - viewportMargin)),
  });
  const paint = (value: number) => {
    const limit = bounds();
    const clamped = Math.max(limit.min, Math.min(limit.max, value));
    overshoot.current = value - clamped;
    elementRef.current?.style.setProperty("--dl-resizable-width", `${clamped}px`);
    return clamped;
  };
  useLayoutEffect(() => {
    wanted.current = width;
    paint(width);
  }, [width, min, max, viewportMargin, elementRef]);
  useLayoutEffect(() => {
    const resize = () => paint(wanted.current);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [min, max, viewportMargin, elementRef]);
  const drag = useResizeDrag<HTMLElement>(() => {
    const initial = wanted.current;
    return {
      width: initial,
      edge,
      bounds: { min, max },
      cancelOnInterrupt: true,
      resize: (_clamped, raw) => {
        wanted.current = Math.max(min, Math.min(max, raw));
        return paint(wanted.current);
      },
      finish: () => onCommit(wanted.current),
      cleanup: (committed) => {
        if (!committed) {
          wanted.current = initial;
          paint(initial);
        }
      },
    };
  });
  return { ...drag, overshoot };
}

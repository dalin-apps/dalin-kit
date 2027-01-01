"use client";
/**
 * Copy image, Copy video frame and Copy file (0.38), as menu rows an app
 * puts in its own menus and as a copy button, from T3 Code's MediaActions
 * and anchoredCopyToast. A copy that works turns the button's icon to a
 * check for 1.2s with no toast, the family's rule since drive's 2026-11-25
 * pick. One that fails shows a one-line toast on the control that failed.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { canCopyMedia, canCopyVideoFrame, copyFile, copyImage, copyVideoFrame, CopyError } from "../helpers/media-copy.js";
import { CheckGlyph } from "./icons.js";
import { MenuItem } from "./menu.js";
import { cx } from "./cx.js";

/** How long the check stands in for the copy icon, as the table's copy does. */
export const COPIED_MS = 1200;
/** How long a failure's toast stays on its control. */
export const ANCHORED_TOAST_MS = 2400;

type Toast = { id: number; message: string; x: number; y: number; below: boolean };
let nextId = 0;
const listeners = new Set<(toast: Toast | null) => void>();
let current: Toast | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

const emit = (toast: Toast | null) => {
  current = toast;
  for (const listener of listeners) listener(toast);
};

/**
 * Shows a one-line toast on `anchor`, above it, or below when it sits at
 * the top of the window. A second toast replaces the first. It needs
 * `<AnchoredToasts />` mounted once, which `<CopyButton>` and the rows
 * don't do for you.
 */
export function showAnchoredToast(anchor: Element | null | undefined, message: string): void {
  if (!anchor) return;
  const box = anchor.getBoundingClientRect();
  const below = box.top < 48;
  emit({ id: ++nextId, message, x: box.left + box.width / 2, y: below ? box.bottom + 8 : box.top - 8, below });
  clearTimeout(timer);
  timer = setTimeout(() => emit(null), ANCHORED_TOAST_MS);
}

/** The one place anchored toasts draw. Mount it once, beside the app's `<Toaster>`. */
export function AnchoredToasts(): ReactNode {
  const [toast, setToast] = useState<Toast | null>(current);
  useEffect(() => {
    listeners.add(setToast);
    return () => void listeners.delete(setToast);
  }, []);
  if (!toast || typeof document === "undefined") return null;
  return createPortal(
    <div
      key={toast.id}
      className="dl-anchored-toast"
      role="alert"
      data-side={toast.below ? "bottom" : "top"}
      style={{ left: toast.x, top: toast.y }}
    >
      {toast.message}
    </div>,
    document.body,
  );
}

const messageOf = (error: unknown) => (error instanceof CopyError ? error.message : "Couldn't copy");

/**
 * Runs a copy and reports it: `copied` is true for 1.2s after it works,
 * and a failure shows its toast on `anchor`, on the element `run` is
 * given, or else on whatever has focus when it fails.
 */
export function useCopyFeedback(anchor?: RefObject<Element | null>) {
  const [copied, setCopied] = useState(false);
  const clear = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(clear.current), []);
  const run = useCallback(
    async (copy: () => Promise<void>, on?: Element | null) => {
      try {
        await copy();
        setCopied(true);
        clearTimeout(clear.current);
        clear.current = setTimeout(() => setCopied(false), COPIED_MS);
        return true;
      } catch (error) {
        showAnchoredToast(anchor?.current ?? on ?? document.activeElement, messageOf(error));
        return false;
      }
    },
    [anchor],
  );
  return { copied, run };
}

function CopyGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V4H4v12h4" />
    </svg>
  );
}

/** An icon button that copies, turns to a check when it worked, and shows its toast when it didn't. */
export function CopyButton({ copy, label = "Copy", className, disabled }: { copy: () => Promise<void>; label?: string; className?: string; disabled?: boolean }): ReactNode {
  const ref = useRef<HTMLButtonElement | null>(null);
  const { copied, run } = useCopyFeedback(ref);
  return (
    <button
      ref={ref}
      type="button"
      className={cx("dl-copy-button", className)}
      aria-label={copied ? "Copied" : label}
      data-copied={copied ? "" : undefined}
      disabled={disabled}
      onClick={() => void run(copy)}
    >
      {copied ? <CheckGlyph /> : <CopyGlyph />}
    </button>
  );
}

type RowProps = { anchor?: RefObject<Element | null>; children?: ReactNode };

/**
 * The open menu's trigger, where a row's failure shows: the row itself is
 * gone by then. A submenu's trigger sits in the popup, after the page's
 * own trigger, so the first open one is the menu's root.
 */
const openMenuTrigger = () => document.querySelector('[aria-haspopup="menu"][aria-expanded="true"]');

/** A menu row that copies a picture as PNG. Disabled where the page can't write pictures. */
export function CopyImageItem({ src, anchor, children = "Copy image" }: RowProps & { src: string | HTMLImageElement }): ReactNode {
  const { run } = useCopyFeedback(anchor);
  return (
    <MenuItem disabled={!canCopyMedia()} onClick={() => void run(() => copyImage(src), openMenuTrigger())}>
      {children}
    </MenuItem>
  );
}

/** A menu row that copies the frame a video is on. Disabled until there is a frame it may draw. */
export function CopyVideoFrameItem({ video, anchor, children = "Copy video frame" }: RowProps & { video: HTMLVideoElement | null }): ReactNode {
  const { run } = useCopyFeedback(anchor);
  return (
    <MenuItem disabled={!canCopyMedia() || !canCopyVideoFrame(video)} onClick={() => video && void run(() => copyVideoFrame(video), openMenuTrigger())}>
      {children}
    </MenuItem>
  );
}

/** A menu row that copies a file as the clipboard can hold it, or says to download it. */
export function CopyFileItem({ src, type, anchor, children = "Copy file" }: RowProps & { src: string; type?: string }): ReactNode {
  const { run } = useCopyFeedback(anchor);
  return <MenuItem onClick={() => void run(() => copyFile(src, type), openMenuTrigger())}>{children}</MenuItem>;
}

"use client";

import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ComponentProps,
  type MouseEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { startedFromKeyboard } from "../helpers/input-modality.js";
import { reducesMotion } from "../helpers/motion.js";
import { QuietReturn } from "../helpers/quiet-return.js";
import { usePhoneLayout } from "../toast/use-phone-layout.js";
import { cx, withClass } from "./cx.js";
import { PopupActionsProvider, ignoreHeldEscape, renderRetainedPopup, usePopupActionsRef } from "./open-popups.js";
import { Sheet, SheetBody, SheetContent, type SheetChangeDetails } from "./sheet.js";

/**
 * The family's dialog (0.33): one centred card on a computer and the kit's
 * own sheet on a phone, with the same parts in both.
 *
 *   <Dialog open={open} onOpenChange={setOpen}>
 *     <DialogContent>
 *       <DialogTitle>Rename this page</DialogTitle>
 *       <DialogDescription>Links to it keep working.</DialogDescription>
 *       {field}
 *       <DialogFooter>
 *         <DialogClose>Cancel</DialogClose>
 *         <DialogAction onClick={save}>Rename</DialogAction>
 *       </DialogFooter>
 *     </DialogContent>
 *   </Dialog>
 *
 * From T3 Code's dialog: focus goes back to what opened it, the content
 * stays drawn while it fades, and one Escape closes one layer (a held
 * Escape repeats nothing). From the owner's picks: solid edges, corners on
 * the settled 7 and 10, no entrance, a 110ms fade out on a click and none
 * on a key. Below the phone width (767px, the toaster's `usePhoneLayout`)
 * it is `<Sheet>` itself, not a copy of it, with the footer's buttons
 * stacked full width at 44px.
 */

export type DialogLayout = "dialog" | "sheet";

/** Why the dialog is opening or closing: Base UI's reasons, and the sheet's `"swipe"` and `"system-back"`. */
export type DialogChangeDetails = {
  reason: string;
  event: Event | undefined;
  /** Refuses the change. Call it inside `onOpenChange`. */
  cancel: () => void;
};

export type DialogProps = {
  open?: boolean;
  defaultOpen?: boolean;
  /** Called before every open and close, with the reason. `details.cancel()` refuses it. */
  onOpenChange?: (open: boolean, details: DialogChangeDetails) => void;
  /** Called once the dialog has finished opening or closing, after its fade. */
  onOpenChangeComplete?: (open: boolean) => void;
  /**
   * A card in the middle of the window, or the phone's sheet. Left out, it
   * follows the phone width the toaster uses (`usePhoneLayout`). An app
   * whose phone layout starts elsewhere passes its own answer.
   */
  layout?: DialogLayout;
  /** Whether a press on the dim closes it. On, as a press on the sheet's scrim does. */
  dismissOnOutsidePress?: boolean;
  /** `close()`, for an app that closes it from outside. */
  actionsRef?: RefObject<{ close: () => void } | null>;
  children?: ReactNode;
};

type DialogState = {
  layout: DialogLayout;
  /** Marks the close as started from a key, so it lands at once. */
  markKey: (event: MouseEvent | KeyboardEvent | undefined) => void;
  instant: boolean;
  /** What had focus as the dialog opened. */
  opener: RefObject<HTMLElement | null>;
};

const DialogContext = createContext<DialogState | null>(null);

function useDialog(part: string): DialogState {
  const state = useContext(DialogContext);
  if (!state) throw new Error(`${part} must be inside <Dialog>`);
  return state;
}

/** The layout a dialog is drawn in, for a part of the app's own inside it. */
export function useDialogLayout(): DialogLayout {
  return useDialog("useDialogLayout").layout;
}

function focused(): HTMLElement | null {
  if (typeof document === "undefined") return null;
  const active = document.activeElement;
  return active instanceof HTMLElement && active !== document.body ? active : null;
}

/** A close a key started: Escape, or a click with no pointer behind it (Enter or Space on a button). */
function keyStarted(event: Event | MouseEvent | undefined): boolean {
  if (!event) return startedFromKeyboard();
  if (event instanceof KeyboardEvent) return true;
  const detail = (event as { detail?: unknown }).detail;
  if ((event.type === "click" || event.type === "pointerup") && detail === 0) return true;
  return false;
}

/**
 * How the dialog closes: at once after a key or under reduced motion, over
 * the fade after a pointer. It also keeps what had focus as it opened.
 */
function useDialogClose(open: boolean | undefined, onOpenChange: DialogProps["onOpenChange"]) {
  const [instant, setInstant] = useState(false);
  const keyed = useRef<boolean | null>(null);
  const markKey = useCallback((event: MouseEvent | KeyboardEvent | undefined) => {
    keyed.current = keyStarted(event as Event | undefined);
  }, []);
  // What had focus as the dialog opened, read before React commits the
  // dialog, so a field inside it that focuses itself can't take its place.
  const opener = useRef<HTMLElement | null>(null);
  const [wasOpen, setWasOpen] = useState(open === true);
  // An app that owns `open` may close the dialog with no word to
  // `onOpenChange`, as the confirm does on its act: the close is judged
  // here, from the last press on one of the dialog's buttons.
  if ((open === true) !== wasOpen) {
    setWasOpen(open === true);
    if (open) opener.current = focused();
    setInstant(!open && closesAtOnce(keyed.current));
    keyed.current = null;
  }
  const change = (next: boolean, details: DialogChangeDetails) => {
    if (next) {
      keyed.current = null;
      opener.current = focused();
    } else {
      // The last press on one of the dialog's own buttons, or the event
      // behind this close.
      keyed.current ??= details.reason === "escape-key" || keyStarted(details.event);
    }
    setInstant(!next && closesAtOnce(keyed.current));
    onOpenChange?.(next, details);
  };
  return { instant, markKey, opener, change };
}

/** A key lands the close at once, as does reduced motion. */
function closesAtOnce(byKey: boolean | null): boolean {
  return (byKey ?? startedFromKeyboard()) || reducesMotion();
}

const toDetails = (details: { reason: string; event?: Event; cancel: () => void }): DialogChangeDetails => ({
  reason: details.reason,
  event: details.event,
  cancel: details.cancel,
});

export function Dialog({
  open,
  defaultOpen,
  onOpenChange,
  onOpenChangeComplete,
  layout,
  dismissOnOutsidePress = true,
  actionsRef,
  children,
}: DialogProps): ReactNode {
  const phone = usePhoneLayout();
  const resolved: DialogLayout = layout ?? (phone ? "sheet" : "dialog");
  const actions = usePopupActionsRef(actionsRef);
  const { instant, markKey, opener, change } = useDialogClose(open, onOpenChange);
  const state: DialogState = { layout: resolved, markKey, instant, opener };
  const shared = { open, defaultOpen, onOpenChangeComplete };

  if (resolved === "sheet") {
    return (
      <DialogContext value={state}>
        <Sheet
          {...shared}
          onOpenChange={(next, details: SheetChangeDetails) => change(next, toDetails(details))}
          dismissOnOutsidePress={dismissOnOutsidePress}
          actionsRef={actions as Ref<{ close: (then?: () => void) => void }>}
        >
          {children}
        </Sheet>
      </DialogContext>
    );
  }
  return (
    <DialogContext value={state}>
      <PopupActionsProvider value={actions}>
        <DialogPrimitive.Root
          {...shared}
          actionsRef={actions as DialogPrimitive.Root.Props["actionsRef"]}
          disablePointerDismissal={!dismissOnOutsidePress}
          onOpenChange={ignoreHeldEscape((next, details) => change(next, toDetails(details)))}
        >
          {children}
        </DialogPrimitive.Root>
      </PopupActionsProvider>
    </DialogContext>
  );
}

export function DialogTrigger(props: DialogPrimitive.Trigger.Props): ReactNode {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

type FocusTarget = DialogPrimitive.Popup.Props["initialFocus"];

export type DialogContentProps = Omit<DialogPrimitive.Popup.Props, "children" | "initialFocus" | "finalFocus"> & {
  /** The dialog's accessible name, for one with no `<DialogTitle>`. */
  label?: string;
  /**
   * Where focus lands as it opens. Left out, it is the control marked
   * `data-dl-autofocus` (the kit's confirm marks Cancel), then the first
   * control on a computer, and the panel itself on a phone, where a
   * focused field would raise the keyboard over the sheet.
   */
  initialFocus?: FocusTarget;
  /** Where focus goes as it closes. Left out, back to what opened it, if it is still on the page. */
  finalFocus?: DialogPrimitive.Popup.Props["finalFocus"];
  /** The element the dialog is drawn into, in place of `<body>`. */
  container?: DialogPrimitive.Portal.Props["container"];
  children?: ReactNode;
};

const AUTOFOCUS = "[data-dl-autofocus]:not(:disabled)";

/**
 * The card, with the dim behind it. On a phone it is `<SheetContent>`,
 * with the children in its scrolling body.
 */
export function DialogContent({
  label,
  initialFocus,
  finalFocus,
  container,
  className,
  children,
  ...props
}: DialogContentProps): ReactNode {
  const { layout, instant, opener } = useDialog("DialogContent");
  const popup = useRef<HTMLDivElement | null>(null);
  // Focus goes back to what opened the dialog, unless it has left the page
  // or focus has already moved somewhere else.
  const ownFinal = () => {
    const doc = popup.current?.ownerDocument ?? document;
    const active = doc.activeElement;
    if (active && active !== doc.body && !popup.current?.contains(active)) return false;
    const back = opener.current;
    return back?.isConnected && !popup.current?.contains(back) ? back : null;
  };
  const ownInitial = (openType: string) => {
    const marked = popup.current?.querySelector<HTMLElement>(AUTOFOCUS);
    if (marked) return marked;
    if (layout === "sheet" || openType === "touch") return popup.current;
    return true;
  };
  const marks = { "data-layout": layout, "data-instant": instant ? "" : undefined };

  if (layout === "sheet") {
    return (
      <SheetContent
        ref={popup}
        label={label}
        container={container}
        initialFocus={initialFocus ?? ownInitial}
        finalFocus={finalFocus ?? ownFinal}
        {...(props as object)}
        className={withClass("dl-dialog-sheet", className as string | undefined)}
      >
        <SheetBody className="dl-dialog-sheet-body">{children}</SheetBody>
      </SheetContent>
    );
  }
  return (
    <DialogPrimitive.Portal container={container}>
      <DialogPrimitive.Backdrop forceRender data-slot="dialog-scrim" className="dl-dialog-scrim" {...marks} />
      <DialogPrimitive.Viewport data-slot="dialog-viewport" className="dl-dialog-viewport">
        <DialogPrimitive.Popup
          ref={popup}
          data-slot="dialog"
          aria-label={label}
          initialFocus={initialFocus ?? ownInitial}
          finalFocus={finalFocus ?? ownFinal}
          render={renderRetainedPopup}
          {...marks}
          {...props}
          className={withClass("dl-dialog", className)}
        >
          <QuietReturn />
          {children}
        </DialogPrimitive.Popup>
      </DialogPrimitive.Viewport>
    </DialogPrimitive.Portal>
  );
}

/** The question or heading, which also names the dialog for a screen reader. */
export function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props): ReactNode {
  return <DialogPrimitive.Title data-slot="dialog-title" {...props} className={withClass("dl-dialog-title", className)} />;
}

/** A muted line under the title, read as the dialog's description. */
export function DialogDescription({ className, ...props }: DialogPrimitive.Description.Props): ReactNode {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      {...props}
      className={withClass("dl-dialog-description", className)}
    />
  );
}

/** A fainter line under the description: what else goes with the act. */
export function DialogDetails({ className, ...props }: ComponentProps<"div">): ReactNode {
  return <div data-slot="dialog-details" {...props} className={cx("dl-dialog-details", className)} />;
}

/**
 * The row of buttons. On a computer they sit at the right, the way out
 * first. On a phone they stack full width at 44px with the act on top,
 * where the thumb is, and the way out under it.
 */
export function DialogFooter({ className, ...props }: ComponentProps<"div">): ReactNode {
  const { layout } = useDialog("DialogFooter");
  return <div data-slot="dialog-footer" data-layout={layout} {...props} className={cx("dl-dialog-footer", className)} />;
}

export type DialogButtonProps = {
  /** `"danger"` fills the button with the family's red, for an act that can't be undone. */
  variant?: "default" | "danger" | "quiet";
  /** Whether this button takes focus as the dialog opens. */
  autoFocus?: boolean;
};

/** The way out: closes the dialog, and `onOpenChange` hears `"close-press"`. */
export function DialogClose({
  className,
  autoFocus,
  onClick,
  ...props
}: DialogPrimitive.Close.Props & Pick<DialogButtonProps, "autoFocus">): ReactNode {
  const { markKey } = useDialog("DialogClose");
  return (
    <DialogPrimitive.Close
      data-slot="dialog-close"
      data-variant="quiet"
      data-dl-autofocus={autoFocus ? "" : undefined}
      {...props}
      onClick={(event) => {
        markKey(event);
        onClick?.(event);
      }}
      className={withClass("dl-dialog-button", className)}
    />
  );
}

/**
 * The act: a filled button in the app's accent, or in red for `"danger"`.
 * It does not close the dialog by itself: the app closes it in `onClick`,
 * once the act is done or under way.
 */
export function DialogAction({
  variant = "default",
  autoFocus,
  className,
  onClick,
  ...props
}: ComponentProps<"button"> & DialogButtonProps): ReactNode {
  const { markKey } = useDialog("DialogAction");
  return (
    <button
      type="button"
      data-slot="dialog-action"
      data-variant={variant}
      data-dl-autofocus={autoFocus ? "" : undefined}
      {...props}
      onClick={(event) => {
        markKey(event);
        onClick?.(event);
      }}
      className={cx("dl-dialog-button", className)}
    />
  );
}

import { type ComponentProps, type ReactNode, type RefObject } from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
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
    actionsRef?: RefObject<{
        close: () => void;
    } | null>;
    children?: ReactNode;
};
/** The layout a dialog is drawn in, for a part of the app's own inside it. */
export declare function useDialogLayout(): DialogLayout;
export declare function Dialog({ open, defaultOpen, onOpenChange, onOpenChangeComplete, layout, dismissOnOutsidePress, actionsRef, children, }: DialogProps): ReactNode;
export declare function DialogTrigger(props: DialogPrimitive.Trigger.Props): ReactNode;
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
/**
 * The card, with the dim behind it. On a phone it is `<SheetContent>`,
 * with the children in its scrolling body.
 */
export declare function DialogContent({ label, initialFocus, finalFocus, container, className, children, ...props }: DialogContentProps): ReactNode;
/** The question or heading, which also names the dialog for a screen reader. */
export declare function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props): ReactNode;
/** A muted line under the title, read as the dialog's description. */
export declare function DialogDescription({ className, ...props }: DialogPrimitive.Description.Props): ReactNode;
/** A fainter line under the description: what else goes with the act. */
export declare function DialogDetails({ className, ...props }: ComponentProps<"div">): ReactNode;
/**
 * The row of buttons. On a computer they sit at the right, the way out
 * first. On a phone they stack full width at 44px with the act on top,
 * where the thumb is, and the way out under it.
 */
export declare function DialogFooter({ className, ...props }: ComponentProps<"div">): ReactNode;
export type DialogButtonProps = {
    /** `"danger"` fills the button with the family's red, for an act that can't be undone. */
    variant?: "default" | "danger" | "quiet";
    /** Whether this button takes focus as the dialog opens. */
    autoFocus?: boolean;
};
/** The way out: closes the dialog, and `onOpenChange` hears `"close-press"`. */
export declare function DialogClose({ className, autoFocus, onClick, ...props }: DialogPrimitive.Close.Props & Pick<DialogButtonProps, "autoFocus">): ReactNode;
/**
 * The act: a filled button in the app's accent, or in red for `"danger"`.
 * It does not close the dialog by itself: the app closes it in `onClick`,
 * once the act is done or under way.
 */
export declare function DialogAction({ variant, autoFocus, className, onClick, ...props }: ComponentProps<"button"> & DialogButtonProps): ReactNode;
export {};
//# sourceMappingURL=dialog.d.ts.map
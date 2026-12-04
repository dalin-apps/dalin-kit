import { type MouseEvent, type ReactNode } from "react";
import type { Action } from "sonner";
/** The class on a toast action's keycap: toast.css shows it in the desktop column alone. */
export declare const TOAST_KEY_CLASS = "dl-toast-key";
/** A toast's button, as an app writes it, with the key that runs it from the keyboard. */
export type ToastActionInit = {
    label: ReactNode;
    onClick: (event: MouseEvent<HTMLButtonElement>) => void;
    /**
     * The one key that runs the action, such as "Z" for Undo. The kit draws
     * it as a keycap after the label in the desktop column, and never on the
     * phone, where a key means nothing. Leave it out for no keycap.
     */
    keyHint?: string | null;
};
/**
 * A toast's button that can show its key (0.20, K2 from mail's details
 * pass). Sonner's action takes a label and a click; this hands it back with
 * the key drawn after the label as the family's keycap (`<Kbd>`):
 *
 *   toast.success("Archived", { action: toastAction({ label: "Undo", onClick: undo, keyHint: "Z" }) });
 *
 * The cap is a picture, hidden from a screen reader, so the button is still
 * named "Undo". The key is said on the button instead, as its
 * `aria-keyshortcuts`. With no `keyHint` the action is Sonner's own, as if
 * the app had written it out, so no app has to pass one.
 */
export declare function toastAction({ label, onClick, keyHint }: ToastActionInit): Action;
//# sourceMappingURL=toast-action.d.ts.map
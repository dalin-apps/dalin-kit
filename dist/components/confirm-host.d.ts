import { type ReactNode } from "react";
import { type ConfirmQueue } from "../helpers/confirm.js";
import { type DialogLayout } from "./dialog.js";
export type ConfirmHostProps = {
    /** The queue it draws. The page's own, which `requestConfirm` asks, unless given. */
    queue?: ConfirmQueue;
    /** A card or the phone's sheet. Left out, it follows the phone width, as `<Dialog>` does. */
    layout?: DialogLayout;
    /** Extra classes for the card. */
    className?: string;
};
/**
 * Draws the questions `requestConfirm` asks, one at a time, in the kit's
 * `<Dialog>` as an alert dialog. Mount it once, at the app's root:
 *
 *   <ConfirmHost />
 *
 * Cancel holds focus first, so Enter never commits a question nobody read.
 * Escape, a press on the dim and a swipe down on the phone answer Cancel.
 * Unmounting it answers every waiting question `false`.
 */
export declare function ConfirmHost({ queue, layout, className }: ConfirmHostProps): ReactNode;
//# sourceMappingURL=confirm-host.d.ts.map
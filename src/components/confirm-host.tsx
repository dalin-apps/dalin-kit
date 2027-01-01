"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { confirmQueue, type ConfirmQueue } from "../helpers/confirm.js";
import {
  Dialog,
  DialogAction,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogDetails,
  DialogFooter,
  DialogTitle,
  type DialogLayout,
} from "./dialog.js";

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
export function ConfirmHost({ queue = confirmQueue, layout, className }: ConfirmHostProps): ReactNode {
  const state = useSyncExternalStore(queue.subscribe, queue.read, queue.read);
  const shown = state.status === "idle" ? null : state;
  const answer = (confirmed: boolean) => queue.respond(state, confirmed);
  return (
    <Dialog
      open={state.status === "confirming"}
      layout={layout}
      onOpenChange={(open) => {
        if (!open) answer(false);
      }}
      onOpenChangeComplete={(open) => {
        if (!open) queue.completeClose(state);
      }}
    >
      <DialogContent role="alertdialog" data-variant={shown?.variant} className={className}>
        {shown ? (
          <>
            <DialogTitle>{shown.title}</DialogTitle>
            {shown.description ? <DialogDescription>{shown.description}</DialogDescription> : null}
            {shown.details ? <DialogDetails>{shown.details}</DialogDetails> : null}
            <DialogFooter>
              <DialogClose autoFocus={shown.initialFocus !== "confirm"}>{shown.cancelLabel}</DialogClose>
              <DialogAction
                variant={shown.variant}
                autoFocus={shown.initialFocus === "confirm"}
                onClick={() => answer(true)}
              >
                {shown.confirmLabel}
              </DialogAction>
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

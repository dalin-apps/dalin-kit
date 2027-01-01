/**
 * Copy image, Copy video frame and Copy file (0.38), as menu rows an app
 * puts in its own menus and as a copy button, from T3 Code's MediaActions
 * and anchoredCopyToast. A copy that works turns the button's icon to a
 * check for 1.2s with no toast, the family's rule since drive's 2026-11-25
 * pick. One that fails shows a one-line toast on the control that failed.
 */
import { type ReactNode, type RefObject } from "react";
/** How long the check stands in for the copy icon, as the table's copy does. */
export declare const COPIED_MS = 1200;
/** How long a failure's toast stays on its control. */
export declare const ANCHORED_TOAST_MS = 2400;
/**
 * Shows a one-line toast on `anchor`, above it, or below when it sits at
 * the top of the window. A second toast replaces the first. It needs
 * `<AnchoredToasts />` mounted once, which `<CopyButton>` and the rows
 * don't do for you.
 */
export declare function showAnchoredToast(anchor: Element | null | undefined, message: string): void;
/** The one place anchored toasts draw. Mount it once, beside the app's `<Toaster>`. */
export declare function AnchoredToasts(): ReactNode;
/**
 * Runs a copy and reports it: `copied` is true for 1.2s after it works,
 * and a failure shows its toast on `anchor`, on the element `run` is
 * given, or else on whatever has focus when it fails.
 */
export declare function useCopyFeedback(anchor?: RefObject<Element | null>): {
    copied: boolean;
    run: (copy: () => Promise<void>, on?: Element | null) => Promise<boolean>;
};
/** An icon button that copies, turns to a check when it worked, and shows its toast when it didn't. */
export declare function CopyButton({ copy, label, className, disabled }: {
    copy: () => Promise<void>;
    label?: string;
    className?: string;
    disabled?: boolean;
}): ReactNode;
type RowProps = {
    anchor?: RefObject<Element | null>;
    children?: ReactNode;
};
/** A menu row that copies a picture as PNG. Disabled where the page can't write pictures. */
export declare function CopyImageItem({ src, anchor, children }: RowProps & {
    src: string | HTMLImageElement;
}): ReactNode;
/** A menu row that copies the frame a video is on. Disabled until there is a frame it may draw. */
export declare function CopyVideoFrameItem({ video, anchor, children }: RowProps & {
    video: HTMLVideoElement | null;
}): ReactNode;
/** A menu row that copies a file as the clipboard can hold it, or says to download it. */
export declare function CopyFileItem({ src, type, anchor, children }: RowProps & {
    src: string;
    type?: string;
}): ReactNode;
export {};
//# sourceMappingURL=copy-actions.d.ts.map
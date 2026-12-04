import { type StackSwipeHost } from "./use-stack-swipe.js";
/** The app's side of the band: its nav pill, its haptic tick, its motion switch. */
export type ToastBandProps = StackSwipeHost & {
    /**
     * The band's accessible name. Defaults to "Show notifications"; an app in
     * another language passes its own words.
     */
    label?: string;
};
/** The strip the band lays over a tucked stack's visible edge: as tall as the cards, the gap under a pin, or none. */
export type ToastBandPeek = "cards" | "low" | null;
/**
 * Whether the band reaches up over the edge of the stack tucked behind the
 * pill, and how far. Not over a line, where the band lies on the slivers
 * already. Not while the stack is fanned out, where each toast takes its
 * own taps. Not during a flight, when the other cards are faded out and the
 * toast in the air has a button of its own just above. Under pinned toasts
 * the edge of the first card behind them shows in the gap under the lowest
 * pin, and a stack that is all pins has no card there to show one.
 */
export declare function peekOf(stack: {
    onLine: boolean;
    expanded: boolean;
    flying: boolean;
    pins: number;
    count: number;
}): ToastBandPeek;
/**
 * The dead space around the phone's bottom bar, turned into the way the toast
 * stack fans out. It runs from the pill's top line to the bottom of the
 * screen; the bar's own controls sit above it (the bar's z-index over the
 * band's, one under it) and keep their own taps, so the band only ever
 * answers the gaps between them and the strip below. It renders at all ONLY
 * while toasts exist and the phone layout is on (the width the `<Toaster>`
 * reads): with the stack empty this space stays transparent to the pointer
 * and the page under it keeps its scroll. One tap toggles the fan, and a tap
 * that changes what you see ticks (`onTick`, or `onFan` and `onTuck` apart).
 * While the dock is another surface's line (toast-dock.ts: a parked chip)
 * the band would lie across that surface, so it moves onto the slivers that
 * peek above the line (`toast-band-line` in toast.css), where a tap fans the
 * stack as it does beside the bar. Under a cover (a sheet, a dialog, or
 * whatever `<Toaster cover>` names) it is inert and out of the tab order.
 *
 * The edge of the stack tucked behind the pill is the band's too, from
 * 0.19: the cards' top edges show above the pill, over the band's own box,
 * and a tap there used to reach the page under the toast. The band reaches
 * up over that strip (`data-peek`, toast.css), so the tap fans the stack.
 *
 * The gaps level with the pill also take the swipe the pill does
 * (use-stack-swipe.ts): up past the pill fans the stack out, down tucks it.
 * The strip under the pill stays a tap, because that strip runs into the
 * system's home gesture.
 *
 * Mount it wherever the bottom bar shows. The stack's count comes from the
 * shared store, so the band is right the instant it mounts.
 *
 * It is a real button, named "Show notifications", with `aria-expanded`
 * saying whether the stack is out. The tucked cards and their buttons are
 * out of the tab order (toaster.tsx), so this is the way a keyboard or a
 * screen reader reaches them: Tab lands here, Enter fans the stack, and the
 * toasts are the next stops. Version 0 hid it from both (`aria-hidden`,
 * `tabIndex={-1}`), which left a tucked Undo reachable by no key at all.
 * The band is as wide as the screen, so its keyboard ring is drawn around
 * the pill's footprint instead of its own box (toast.css).
 */
export declare function ToastBand({ label, ...host }: ToastBandProps): import("react").JSX.Element | null;
//# sourceMappingURL=toast-band.d.ts.map
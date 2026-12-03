/** How long a control stays marked for a quiet return: a close and its fade, with room. */
export declare const QUIET_FOCUS_HOLD_MS = 1000;
/**
 * Whether the pointer was the last thing used, read as a surface opens.
 * False where no `watchInputModality` runs: with nothing to say what opened
 * a surface, the ring stays as the browser draws it.
 */
export declare function openedByPointer(): boolean;
/** Focuses a control with no ring and no scroll: the return for a surface the pointer opened. */
export declare function focusQuietly(el: HTMLElement | SVGElement | null | undefined): void;
/**
 * Makes the next `focus()` sent to a control draw no ring, whoever sends
 * it, for up to `holdMs`. It is for a focus the kit does not send itself:
 * Base UI returns focus as a surface leaves the page, and decides then
 * whether to return it at all (not after a Tab out of the surface, not
 * while another surface is opening). Those decisions stay Base UI's. The
 * control's own `focus` is shadowed for that one call, which adds
 * `focusVisible: false` and steps aside, and the shadow goes at the end of
 * the hold if nothing called it.
 */
export declare function quietNextFocus(el: Element | null | undefined, holdMs?: number): void;
//# sourceMappingURL=quiet-focus.d.ts.map
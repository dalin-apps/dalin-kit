/**
 * Focus handed back with no ring (0.19, from mail's pass).
 *
 * The family rule: the keyboard ring shows only after a key. A surface the
 * pointer opened broke it on the way out. Press a button, close what it
 * opened with Escape, and the button got focus back wearing the ring, for
 * as long as it kept focus: Escape is a key, so the browser draws the ring
 * on the next element script focuses, and Base UI asks for it by name
 * (`focus({ focusVisible: true })`) whenever a key closed the surface.
 *
 * So the question moves from how the surface closed to how it opened. One
 * the keyboard opened gives focus back with the ring, as before. One the
 * pointer opened gives it back without: focus still returns, so the next
 * Tab starts from the control, and nothing is drawn until a key moves it.
 *
 * It rests on `focus({ focusVisible: false })`. A browser that does not
 * know the option ignores it and draws the ring as it did.
 */
import { INPUT_ATTR } from "./input-modality.js";

/** How long a control stays marked for a quiet return: a close and its fade, with room. */
export const QUIET_FOCUS_HOLD_MS = 1000;

/** The option, which TypeScript's DOM types do not carry yet. */
type QuietOptions = FocusOptions & { focusVisible?: boolean };

/**
 * Whether the pointer was the last thing used, read as a surface opens.
 * False where no `watchInputModality` runs: with nothing to say what opened
 * a surface, the ring stays as the browser draws it.
 */
export function openedByPointer(): boolean {
  return typeof document !== "undefined" && document.documentElement.getAttribute(INPUT_ATTR) === "pointer";
}

/** Focuses a control with no ring and no scroll: the return for a surface the pointer opened. */
export function focusQuietly(el: HTMLElement | SVGElement | null | undefined): void {
  el?.focus({ preventScroll: true, focusVisible: false } as QuietOptions);
}

/** The controls waiting for a quiet focus, each with what puts its own `focus` back. */
const waiting = new WeakMap<Element, () => void>();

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
export function quietNextFocus(el: Element | null | undefined, holdMs = QUIET_FOCUS_HOLD_MS): void {
  if (!el || !("focus" in el) || typeof el.focus !== "function") return;
  // Already waiting: the hold starts again.
  waiting.get(el)?.();
  // A control with a `focus` of its own, set by the app, is left alone.
  if (Object.prototype.hasOwnProperty.call(el, "focus")) return;
  const target = el as HTMLElement;
  let timer = 0;
  const restore = () => {
    if (waiting.get(el) !== restore) return;
    waiting.delete(el);
    window.clearTimeout(timer);
    delete (target as { focus?: unknown }).focus;
  };
  target.focus = function quietFocus(this: HTMLElement, options?: FocusOptions) {
    restore();
    this.focus({ ...options, focusVisible: false } as QuietOptions);
  };
  waiting.set(el, restore);
  timer = window.setTimeout(restore, holdMs);
}

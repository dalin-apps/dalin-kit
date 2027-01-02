"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react";
import { reducesMotion } from "../helpers/motion.js";
import { pushBackEntry, type BackEntry } from "./back-entry.js";
import { cx } from "./cx.js";
import { ChevronLeftGlyph } from "./icons.js";
import { sheetReleaseVelocity, type SheetSample } from "./sheet-release.js";
import { useSheetPagesHost, type SheetPagesHandle } from "./sheet.js";
import {
  SHEET_PAGE_MS,
  backSheetPage,
  currentSheetPage,
  popToSheetPage,
  pushSheetPage,
  sheetPageAxis,
  sheetPageDragHeight,
  sheetPageEdgeStart,
  sheetPageGoesBack,
  sheetPageReturn,
  sheetPageSettleMs,
  sheetPageTurn,
  type SheetPageEntry,
} from "./sheet-pages-stack.js";

/**
 * Pages inside the family's sheet, under a header that stays. Calendar's
 * event sheet is the first: the event's coloured header (calendar, title,
 * when) stays at the top while Repeat, and then Custom, turn in under it.
 *
 *   <Sheet open={open} onOpenChange={setOpen} systemBack>
 *     <SheetContent label="Event">
 *       <EventHeader />
 *       <SheetPages root="event">
 *         <SheetPage page="event">
 *           <SheetBody><RepeatRow /></SheetBody>
 *         </SheetPage>
 *         <SheetPage page="repeat" title="Repeat">
 *           <SheetBody>...</SheetBody>
 *         </SheetPage>
 *       </SheetPages>
 *     </SheetContent>
 *   </Sheet>
 *
 * and a row inside it opens a page with `useSheetPages().push("repeat")`.
 *
 * What it does, with the reason where the reason is not plain:
 *
 * - A page slides in from the right over `SHEET_PAGE_MS` (160ms) on the
 *   family's curve, with no spring, and the pages' height eases to fit it
 *   over the same time, so the header rides up or down with the sheet's
 *   top. Under reduced motion the page swaps at once.
 * - The pages are clipped with `overflow: clip`, which no script and no
 *   focus can scroll. The first drawing of this broke because its clip was
 *   a scrollable `overflow: hidden` box: focusing the new page's title
 *   scrolled it sideways and left two half pages on the glass. Focus also
 *   moves with `preventScroll`.
 * - A turn is a set of Web Animations, not a transition on a class. A
 *   second tap mid-turn cancels them, settles the last turn at its end, and
 *   starts from there. At rest only the page on show is drawn: the others
 *   on the stack are `hidden` and `inert`, and keep their state.
 * - The chevron beside a page's title, Escape, the browser's or the phone's
 *   back and a drag from the sheet's left edge each go back one page. The
 *   drag follows the finger, the height with it, and settles back if it
 *   stops short of a third of the width.
 * - The whole stack takes one history entry: the sheet's own where it has
 *   `systemBack`, or one of the pages' own while a page stands over the
 *   root where it has not.
 * - Focus goes to the new page's title, and on the way back to the row
 *   that opened the page.
 */

/** What `useSheetPages()` and `actionsRef` give: the stack and the moves on it. */
export type SheetPagesApi = {
  /** The page on show. */
  current: string;
  /** How many pages stand over the root: 0 at the root. */
  depth: number;
  /** The pages on the stack, the root first. */
  stack: readonly string[];
  /**
   * Opens a page over the one on show. Focus comes back to `opener` on the
   * way back, or to whatever had focus as it opened. A page already on the
   * stack is gone back to instead.
   */
  push: (page: string, options?: { opener?: HTMLElement | null }) => void;
  /** One page back. Nothing at the root. */
  back: () => void;
  /** Back to `page`, in one turn, with every page over it gone. With no page, back to the root. */
  popTo: (page?: string) => void;
};

export type SheetPagesProps = {
  /** The page the stack starts on, which never leaves it. */
  root: string;
  /** Called with the stack, the root first, after each change. */
  onChange?: (stack: readonly string[]) => void;
  /**
   * Whether the browser's and the phone's back go back one page. On by
   * default. Where the sheet has `systemBack`, the pages share its entry.
   * Where it has not, they hold one entry of their own while a page stands
   * over the root.
   */
  systemBack?: boolean;
  /** A ref that receives the same moves as `useSheetPages()`, for an app outside the stack. */
  actionsRef?: Ref<SheetPagesApi>;
  /** Extra classes beside `dl-sheet-pages`. */
  className?: string;
  children?: ReactNode;
};

export type SheetPageProps = Omit<ComponentProps<"section">, "title"> & {
  /** The page's name on the stack, which `push()` takes. */
  page: string;
  /**
   * The page's title, drawn at its top with a back chevron before it on
   * every page but the root. Focus lands here as the page opens.
   */
  title?: ReactNode;
  /** The accessible name of the back chevron. "Back". */
  backLabel?: string;
};

type Entry = SheetPageEntry<HTMLElement>;

type PagesContextValue = {
  api: SheetPagesApi;
  root: string;
  /** The pages drawn: on the stack, or still turning out. */
  drawn: ReadonlySet<string>;
};

const PagesContext = createContext<PagesContextValue | null>(null);

/** The stack a part sits in, and the moves on it. Inside `<SheetPages>` only. */
export function useSheetPages(): SheetPagesApi {
  const value = useContext(PagesContext);
  if (!value) throw new Error("useSheetPages() must be inside <SheetPages>.");
  return value.api;
}

/** The mark on a page while it turns: out of the flow, at the top of the pages. */
const TURNING_ATTR = "data-dl-turning";
/** Base UI's mark for a region whose gestures are its own. `"x"` keeps a downward drag for the sheet. */
const BASE_IGNORE_ATTR = "data-base-ui-swipe-ignore";
/** The family's curve (--dl-ease). */
const EASE = "cubic-bezier(0.2, 0.8, 0.2, 1)";
/** How long after a drag a click is taken for its own end, and dropped. */
const DRAG_CLICK_MS = 80;

type Change = { before: readonly Entry[]; after: readonly Entry[]; handled: boolean };
type Step = [el: HTMLElement, from: Keyframe, to: Keyframe];

const shift = (to: string): Keyframe => ({ transform: to === "0" ? "none" : `translateX(${to})` });

/** A page taken out of the flow for a turn, at the height it has now, so it keeps its scroll. */
function lift(page: HTMLElement): void {
  page.style.height = `${page.offsetHeight}px`;
  page.setAttribute(TURNING_ATTR, "");
}

/** Where focus goes on a page: the row that opened the page just left, else its title, else the panel. */
function focusTarget(page: HTMLElement, opener: HTMLElement | null, panel: Element): HTMLElement | null {
  if (opener && opener.isConnected && page.contains(opener)) return opener;
  const title = page.querySelector<HTMLElement>("[data-dl-page-title]");
  if (title) return title;
  return panel instanceof HTMLElement ? panel : null;
}

/** A drag back from the edge, from the press to the release. */
type Drag = {
  id: number;
  x: number;
  y: number;
  on: boolean;
  dx: number;
  width: number;
  /** The pages' height with the page on show, and with the one under it. */
  here: number;
  under: number;
  samples: SheetSample[];
};

/**
 * The pages' DOM while they turn: which page is drawn, the animations in
 * hand, and the settle once they end. The stack itself is React's; this
 * writes only what a turn needs and takes it all off again at rest.
 */
class PageMotion {
  private running: Animation[] = [];
  constructor(
    private readonly box: RefObject<HTMLDivElement | null>,
    /** Called once a turn has ended and the pages are at rest. */
    private readonly onRest: () => void,
  ) {}

  get el(): HTMLDivElement | null {
    return this.box.current;
  }

  get busy(): boolean {
    return this.running.length > 0;
  }

  page(id: string | undefined): HTMLElement | null {
    const el = this.el;
    if (!el || id === undefined) return null;
    for (const child of el.children) {
      if (child instanceof HTMLElement && child.dataset.dlPage === id) return child;
    }
    return null;
  }

  /** Whether a turn is drawn at once: reduced motion, or no Web Animations to draw it with. */
  instant(): boolean {
    const el = this.el;
    return !el || reducesMotion() || typeof el.animate !== "function";
  }

  /** Puts the pages at rest on `id`: it alone drawn, in the flow, and every style a turn wrote gone. */
  settle(id: string): void {
    const el = this.el;
    if (!el) return;
    for (const child of el.children) {
      if (!(child instanceof HTMLElement) || child.dataset.dlPage === undefined) continue;
      const on = child.dataset.dlPage === id;
      child.hidden = !on;
      child.inert = !on;
      child.removeAttribute(TURNING_ATTR);
      child.style.removeProperty("transform");
      child.style.removeProperty("height");
    }
    el.style.removeProperty("height");
    el.removeAttribute("data-dragging");
  }

  /** Cancels the turn in hand. The pages are left for the caller to settle. */
  stop(): void {
    const running = this.running;
    this.running = [];
    for (const animation of running) animation.cancel();
  }

  /** Runs one turn's animations, and settles on `id` once all of them end, if no other turn took over. */
  run(steps: readonly Step[], ms: number, id: string): void {
    const animations = steps.map(([el, from, to]) => el.animate([from, to], { duration: ms, easing: EASE }));
    this.running = animations;
    Promise.all(animations.map((animation) => animation.finished)).then(
      () => {
        if (this.running !== animations) return;
        this.running = [];
        this.settle(id);
        this.onRest();
      },
      () => {},
    );
  }

  /** Turns from page `was` to page `now`: 1 brings `now` in from the right, -1 takes `was` out to the right. */
  turn(was: string, now: string, direction: number): void {
    const el = this.el;
    const from = this.page(was);
    const to = this.page(now);
    this.stop();
    if (!el || !from || !to || this.instant()) {
      this.settle(now);
      this.onRest();
      return;
    }
    // From the last turn's end, whatever was in hand.
    this.settle(was);
    const startHeight = el.offsetHeight;
    lift(from);
    from.inert = true;
    to.hidden = false;
    to.inert = false;
    const endHeight = el.offsetHeight;
    el.style.height = `${endHeight}px`;
    // Where each part ends, so nothing steps back between the last frame and the settle.
    from.style.transform = `translateX(${-direction * 100}%)`;
    this.run(
      [
        [el, { height: `${startHeight}px` }, { height: `${endHeight}px` }],
        [from, shift("0"), shift(`${-direction * 100}%`)],
        [to, shift(`${direction * 100}%`), shift("0")],
      ],
      SHEET_PAGE_MS,
      now,
    );
  }

  /** Takes two pages in hand for a drag: the one under comes out beside the one on show, both out of the flow. */
  grab(drag: Drag, now: HTMLElement, below: HTMLElement): void {
    const el = this.el!;
    this.stop();
    this.settle(now.dataset.dlPage!);
    drag.here = el.offsetHeight;
    lift(now);
    below.hidden = false;
    drag.under = el.offsetHeight;
    lift(below);
    el.style.height = `${drag.here}px`;
    el.setAttribute("data-dragging", "");
    drag.width = el.offsetWidth;
  }

  /** Draws a drag where the finger has it. */
  follow(drag: Drag, now: HTMLElement, below: HTMLElement): void {
    now.style.transform = `translateX(${drag.dx}px)`;
    below.style.transform = `translateX(${drag.dx - drag.width}px)`;
    this.el!.style.height = `${sheetPageDragHeight({ dx: drag.dx, width: drag.width, from: drag.here, to: drag.under })}px`;
  }

  /** Finishes a drag from where the finger let go: back to the page under, or settled on the one on show. */
  release(drag: Drag, now: HTMLElement, below: HTMLElement, back: boolean): void {
    const el = this.el!;
    const id = (back ? below : now).dataset.dlPage!;
    const height = back ? drag.under : drag.here;
    const steps: Step[] = [
      [el, { height: `${el.offsetHeight}px` }, { height: `${height}px` }],
      [now, shift(`${drag.dx}px`), shift(back ? "100%" : "0")],
      [below, shift(`${drag.dx - drag.width}px`), shift(back ? "0" : "-100%")],
    ];
    el.style.height = `${height}px`;
    now.style.transform = back ? "translateX(100%)" : "none";
    below.style.transform = back ? "none" : "translateX(-100%)";
    now.inert = back;
    below.inert = !back;
    if (this.instant()) this.settle(id);
    else this.run(steps, sheetPageSettleMs({ dx: drag.dx, width: drag.width, back }), id);
  }
}

/**
 * One history entry of the pages' own, where the sheet holds none: while
 * `held` is true. The back takes it and goes back a page, and a page still
 * over the root after that gets a fresh one (the effect reads each depth).
 */
function usePagesEntry(held: boolean, depth: number, goBack: () => void): void {
  const entry = useRef<BackEntry | null>(null);
  const mounted = useRef(false);
  const backRef = useRef(goBack);
  backRef.current = goBack;
  const onBack = useCallback(() => {
    entry.current = null;
    backRef.current();
  }, []);
  useEffect(() => {
    if (held && !entry.current) entry.current = pushBackEntry(onBack);
    if (held || !entry.current) return;
    const gone = entry.current;
    entry.current = null;
    gone.pop();
  }, [held, depth, onBack]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      // Strict mode runs this and mounts again at once: only a real unmount lets the entry go.
      queueMicrotask(() => {
        if (mounted.current) return;
        const gone = entry.current;
        entry.current = null;
        gone?.pop();
      });
    };
  }, []);
}

/** Whether a press may start a drag back: the main button of a mouse, or the first finger. */
const mayPress = (event: PointerEvent) => event.isPrimary && (event.pointerType !== "mouse" || event.button === 0);

/**
 * The drag back from the sheet's left edge. `stack` is read at each
 * event, and `goBack` is a back the drag has already drawn.
 */
function useEdgeDrag(motion: PageMotion, stack: RefObject<readonly Entry[]>, goBack: () => void): void {
  const backRef = useRef(goBack);
  backRef.current = goBack;
  useEffect(() => {
    const el = motion.el;
    const win = el?.ownerDocument.defaultView;
    if (!el || !win) return;
    let drag: Drag | null = null;
    let droppedAt = Number.NEGATIVE_INFINITY;

    const pair = () => {
      const list = stack.current;
      const now = motion.page(list[list.length - 1]?.id);
      const below = motion.page(list[list.length - 2]?.id);
      return now && below ? { now, below } : null;
    };
    const own = (event: PointerEvent) => (drag && event.pointerId === drag.id ? drag : null);

    const onDown = (event: PointerEvent) => {
      if (drag || !mayPress(event)) return;
      const left = el.getBoundingClientRect().left;
      const start = sheetPageEdgeStart({ depth: stack.current.length - 1, x: event.clientX, left });
      // A press at the edge is the pages' sideways and still the sheet's
      // downward: Base UI reads this mark as the press lands.
      el.toggleAttribute(BASE_IGNORE_ATTR, start);
      if (start) el.setAttribute(BASE_IGNORE_ATTR, "x");
      if (!start) return;
      const sample = { y: event.clientX, t: event.timeStamp };
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, on: false, dx: 0, width: 0, here: 0, under: 0, samples: [sample] };
    };

    /** Whether the press has become a drag back, taking the pages in hand as it does. */
    const engaged = (held: Drag, dx: number, dy: number): boolean => {
      if (held.on) return true;
      const axis = sheetPageAxis(dx, dy);
      if (axis === "pending") return false;
      const pages = axis === "x" ? pair() : null;
      if (!pages) {
        drag = null;
        return false;
      }
      motion.grab(held, pages.now, pages.below);
      held.on = true;
      return true;
    };

    const onMove = (event: PointerEvent) => {
      const held = own(event);
      if (!held) return;
      const dx = event.clientX - held.x;
      if (!engaged(held, dx, event.clientY - held.y)) return;
      if (event.cancelable) event.preventDefault();
      held.dx = Math.max(0, Math.min(dx, held.width));
      held.samples.push({ y: event.clientX, t: event.timeStamp });
      if (held.samples.length > 8) held.samples.shift();
      const pages = pair();
      if (pages) motion.follow(held, pages.now, pages.below);
    };

    const onEnd = (event: PointerEvent) => {
      const held = own(event);
      drag = held ? null : drag;
      const pages = held?.on ? pair() : null;
      if (!held || !pages) return;
      droppedAt = event.timeStamp;
      const velocity = sheetReleaseVelocity(held.samples, event.timeStamp);
      const back = event.type !== "pointercancel" && sheetPageGoesBack({ dx: held.dx, width: held.width, velocity });
      motion.release(held, pages.now, pages.below, back);
      if (back) backRef.current();
    };

    // A drag that ends over a button is no press on it.
    const onClick = (event: MouseEvent) => {
      if (event.timeStamp - droppedAt > DRAG_CLICK_MS) return;
      droppedAt = Number.NEGATIVE_INFINITY;
      event.preventDefault();
      event.stopPropagation();
    };

    el.addEventListener("pointerdown", onDown, { capture: true, passive: true });
    el.addEventListener("click", onClick, true);
    win.addEventListener("pointermove", onMove, { capture: true, passive: false });
    win.addEventListener("pointerup", onEnd, true);
    win.addEventListener("pointercancel", onEnd, true);
    return () => {
      el.removeEventListener("pointerdown", onDown, true);
      el.removeEventListener("click", onClick, true);
      win.removeEventListener("pointermove", onMove, true);
      win.removeEventListener("pointerup", onEnd, true);
      win.removeEventListener("pointercancel", onEnd, true);
    };
  }, [motion, stack]);
}

/** What a push remembers as its opener: the one named, or whatever has focus in the pages' document. */
function openerOf(options: { opener?: HTMLElement | null } | undefined, box: HTMLElement | null): HTMLElement | null {
  if (options?.opener !== undefined) return options.opener;
  const active = box?.ownerDocument.activeElement;
  return active instanceof HTMLElement ? active : null;
}

/** Focus for the page now on show, where focus was in the sheet or had nowhere to be. */
function moveFocus(motion: PageMotion, change: Change): void {
  const el = motion.el;
  const page = motion.page(currentSheetPage(change.after)?.id);
  if (!el || !page) return;
  const active = el.ownerDocument.activeElement;
  const panel = el.closest(".dl-sheet") ?? el;
  if (active && active !== el.ownerDocument.body && !panel.contains(active)) return;
  focusTarget(page, sheetPageReturn(change.before, change.after), panel)?.focus({ preventScroll: true });
}

/**
 * Turns the page for each change of stack, before anything is painted. A
 * drag's release has drawn its own turn, and one that landed at once has
 * no end to wait for, so the page it left goes now.
 */
function useTurns(
  stack: readonly Entry[],
  pending: RefObject<Change | null>,
  motion: PageMotion,
  rest: () => void,
): void {
  useLayoutEffect(() => {
    const change = pending.current;
    pending.current = null;
    const now = currentSheetPage(stack)!.id;
    if (!change) {
      motion.settle(now);
      return;
    }
    if (!change.handled) motion.turn(currentSheetPage(change.before)!.id, now, sheetPageTurn(change.before, change.after));
    else if (!motion.busy) rest();
    moveFocus(motion, change);
  }, [stack, pending, motion, rest]);
  useEffect(() => () => motion.stop(), [motion]);
}

/** Registers the pages with their sheet, which asks here first on Escape and on the back. */
function useHostBack(pages: RefObject<SheetPagesHandle | null>, stack: RefObject<readonly Entry[]>, goBack: () => void): void {
  useLayoutEffect(() => {
    const handle: SheetPagesHandle = {
      back() {
        if (stack.current.length < 2) return false;
        goBack();
        return true;
      },
    };
    pages.current = handle;
    return () => {
      if (pages.current === handle) pages.current = null;
    };
  }, [pages, stack, goBack]);
}

/** The pages drawn: those on the stack, and those still turning out. */
function drawnPages(stack: readonly Entry[], leaving: readonly string[]): ReadonlySet<string> {
  return new Set([...stack.map((entry) => entry.id), ...leaving]);
}

/**
 * The stack and the moves on it. Each change is kept in `pending` for the
 * turn that draws it, and a page taken off stays in `leaving` until its
 * turn out has ended (`rest`).
 */
function usePageStack(root: string, onChange: SheetPagesProps["onChange"], box: RefObject<HTMLDivElement | null>) {
  const [stack, setStack] = useState<readonly Entry[]>(() => [{ id: root, opener: null }]);
  const [leaving, setLeaving] = useState<readonly string[]>([]);
  const stackRef = useRef(stack);
  const pending = useRef<Change | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const commit = useCallback((after: readonly Entry[], handled = false) => {
    const before = stackRef.current;
    if (after === before) return;
    const kept = new Set(after.map((entry) => entry.id));
    const gone = before.map((entry) => entry.id).filter((id) => !kept.has(id));
    stackRef.current = after;
    pending.current = { before, after, handled };
    setStack(after);
    if (gone.length > 0) setLeaving((was) => [...new Set([...was, ...gone])]);
    onChangeRef.current?.(after.map((entry) => entry.id));
  }, []);
  const goBack = useCallback(() => commit(backSheetPage(stackRef.current)), [commit]);
  const dragBack = useCallback(() => commit(backSheetPage(stackRef.current), true), [commit]);
  const rest = useCallback(() => setLeaving([]), []);

  const api = useMemo<SheetPagesApi>(
    () => ({
      current: currentSheetPage(stack)!.id,
      depth: stack.length - 1,
      stack: stack.map((entry) => entry.id),
      push: (page, options) => commit(pushSheetPage(stackRef.current, page, openerOf(options, box.current))),
      back: goBack,
      popTo: (page) => commit(popToSheetPage(stackRef.current, page)),
    }),
    [stack, commit, goBack, box],
  );
  const drawn = useMemo(() => drawnPages(stack, leaving), [stack, leaving]);
  return { stack, stackRef, pending, api, drawn, goBack, dragBack, rest };
}

export function SheetPages({ root, onChange, systemBack = true, actionsRef, className, children }: SheetPagesProps): ReactNode {
  const host = useSheetPagesHost();
  const box = useRef<HTMLDivElement | null>(null);
  const { stack, stackRef, pending, api, drawn, goBack, dragBack, rest } = usePageStack(root, onChange, box);
  const [motion] = useState(() => new PageMotion(box, rest));
  const deep = api.depth > 0;

  useTurns(stack, pending, motion, rest);
  useImperativeHandle(actionsRef, () => api, [api]);
  useHostBack(host.pages, stackRef, goBack);
  usePagesEntry(systemBack && !host.systemBack && host.open && deep, api.depth, goBack);
  useEdgeDrag(motion, stackRef, dragBack);

  const value = useMemo<PagesContextValue>(() => ({ api, root, drawn }), [api, root, drawn]);
  return (
    <PagesContext.Provider value={value}>
      <div ref={box} data-slot="sheet-pages" data-deep={deep ? "" : undefined} className={cx("dl-sheet-pages", className)}>
        {children}
      </div>
    </PagesContext.Provider>
  );
}

/**
 * One page of the stack. The root's is drawn from the start, and any other
 * while it is on the stack or turning out. It holds what the app puts in
 * it, under its title: a `<SheetBody>` to scroll, a `<SheetFooter>`.
 */
export function SheetPage({ page, title, backLabel = "Back", className, children, ...props }: SheetPageProps): ReactNode {
  const value = useContext(PagesContext);
  if (!value) throw new Error("<SheetPage> must be inside <SheetPages>.");
  const titleId = useId();
  if (!value.drawn.has(page)) return null;
  const isRoot = page === value.root;
  return (
    <section
      data-slot="sheet-page"
      data-dl-page={page}
      aria-labelledby={title !== undefined ? titleId : undefined}
      {...props}
      className={cx("dl-sheet-page", className)}
    >
      {title !== undefined ? (
        <div className="dl-sheet-page-top">
          {isRoot ? null : (
            <button type="button" className="dl-sheet-page-back" aria-label={backLabel} onClick={() => value.api.back()}>
              <ChevronLeftGlyph width={20} height={20} />
            </button>
          )}
          <h3 id={titleId} className="dl-sheet-page-title" tabIndex={-1} data-dl-page-title="">
            {title}
          </h3>
        </div>
      ) : null}
      {children}
    </section>
  );
}

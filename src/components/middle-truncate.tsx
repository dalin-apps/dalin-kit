"use client";
import { useLayoutEffect, useRef, useState, type ComponentProps } from "react";
import { cx } from "./cx.js";
export type TruncateSplit = (text: string) => readonly [string, string];
export const splitMiddle: TruncateSplit = (text) => {
  const chars = Array.from(text);
  const at = Math.ceil(chars.length / 2);
  return [chars.slice(0, at).join(""), chars.slice(at).join("")];
};
export function splitExtension(text: string): readonly [string, string] {
  const at = text.lastIndexOf(".");
  return at > 0 ? [text.slice(0, at), text.slice(at)] : splitMiddle(text);
}
const pending = new Set<() => void>();
let queued = false;
function batch(callback: () => void) {
  pending.add(callback);
  if (queued) return;
  queued = true;
  queueMicrotask(() => {
    queued = false;
    const work = [...pending];
    pending.clear();
    for (const run of work) run();
  });
}
export type MiddleTruncateProps = Omit<ComponentProps<"span">, "children"> & { children: string; split?: TruncateSplit };
export function MiddleTruncate({ children, split = splitMiddle, className, onCopy, style, ...props }: MiddleTruncateProps) {
  const root = useRef<HTMLSpanElement>(null);
  const measure = useRef<HTMLSpanElement>(null);
  const [text, setText] = useState(children);
  useLayoutEffect(() => {
    let active = true;
    const update = () => {
      const node = measure.current?.firstChild;
      // Measure the row in the same space as the Range: fractional and after
      // transforms. clientWidth rounds to whole pixels and ignores a menu's
      // opening scale, so a label that fits exactly could round under its own
      // text and truncate itself.
      const width = root.current?.getBoundingClientRect().width ?? 0;
      if (!active || !node || !width) return;
      const range = document.createRange();
      if (typeof range.getBoundingClientRect !== "function") return;
      const measurePart = (start: number, end: number) => {
        range.setStart(node, start);
        range.setEnd(node, end);
        return range.getBoundingClientRect().width;
      };
      // The hidden full copy sizes the row, so an untruncated label is as wide
      // as its text; allow half a pixel of subpixel disagreement.
      if (measurePart(0, children.length) <= width + 0.5) {
        setText(children);
        return;
      }
      const [left, right] = split(children);
      const head = Array.from(left),
        tail = Array.from(right);
      const total = head.length + tail.length;
      // Both halves shrink only when the suffix alone would consume the row.
      const ellipsis = measure.current!.ownerDocument.createRange();
      const dot = measure.current!.lastChild!;
      ellipsis.selectNodeContents(dot);
      const ellipsisWidth = ellipsis.getBoundingClientRect().width;
      let low = 0,
        high = total;
      const candidate = (count: number) => {
        const suffixCount = Math.min(tail.length, count);
        const prefixCount = Math.min(head.length, Math.max(0, count - suffixCount));
        return [head.slice(0, prefixCount).join(""), tail.slice(tail.length - suffixCount).join("")] as const;
      };
      while (low < high) {
        const mid = Math.ceil((low + high) / 2);
        const [prefix, suffix] = candidate(mid);
        const used = measurePart(0, prefix.length) + measurePart(children.length - suffix.length, children.length) + ellipsisWidth;
        if (used <= width - 1) low = mid;
        else high = mid - 1;
      }
      const [prefix, suffix] = candidate(low);
      setText(`${prefix}…${suffix}`);
    };
    setText(children);
    batch(update);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => batch(update));
    if (root.current) observer?.observe(root.current);
    return () => {
      active = false;
      observer?.disconnect();
      pending.delete(update);
    };
  }, [children, split]);
  return (
    <span
      {...props}
      ref={root}
      className={cx("dl-middle-truncate", className)}
      title={props.title ?? children}
      style={{
        display: "inline-grid",
        position: "relative",
        minWidth: 0,
        maxWidth: "100%",
        overflow: "hidden",
        whiteSpace: "nowrap",
        verticalAlign: "bottom",
        ...style,
      }}
      onCopy={(event) => {
        onCopy?.(event);
        if (!event.defaultPrevented && event.clipboardData) {
          const selected = event.currentTarget.ownerDocument.getSelection()?.toString() ?? "";
          event.clipboardData.setData("text/plain", selected.replace(/[\r\n]+/g, ""));
          event.preventDefault();
        }
      }}
    >
      <span style={{ gridArea: "1 / 1", minWidth: 0, overflow: "hidden" }}>{text}</span>
      <span
        ref={measure}
        aria-hidden="true"
        style={{ gridArea: "1 / 1", minWidth: 0, visibility: "hidden", whiteSpace: "pre", pointerEvents: "none" }}
      >
        {children}
        <span style={{ position: "absolute", left: 0, top: 0 }}>…</span>
      </span>
    </span>
  );
}

"use client";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Menu, MenuTrigger, MenuContent, MenuItem } from "./menu.js";
import { CheckGlyph } from "./icons.js";
import { cx } from "./cx.js";
export type TableCopyFormat = "markdown" | "csv" | "html" | "png";
export function tableRows(table: HTMLTableElement): string[][] {
  return Array.from(table.rows, (row) => Array.from(row.cells, (cell) => (cell.textContent ?? "").trim()));
}
export function tableToMarkdown(table: HTMLTableElement): string {
  const rows = tableRows(table);
  if (!rows.length) return "";
  const line = (cells: string[]) => `| ${cells.map((value) => value.replace(/\|/g, "\\|").replace(/\r?\n/g, "<br>")).join(" | ")} |`;
  const headings = Array.from(table.rows[0]!.cells, (cell) =>
    getComputedStyle(cell).textAlign === "right" ? "---:" : getComputedStyle(cell).textAlign === "center" ? ":---:" : "---",
  );
  return [line(rows[0]!), line(headings), ...rows.slice(1).map(line)].join("\n");
}
export function tableToCsv(table: HTMLTableElement): string {
  return tableRows(table)
    .map((row) => row.map((value) => `"${value.replace(/"/g, '\"\"')}"`).join(","))
    .join("\r\n");
}
export function tableToHtml(table: HTMLTableElement): string {
  const clean = table.ownerDocument.createElement("table");
  for (const row of table.rows) {
    const target = clean.insertRow();
    for (const cell of row.cells) {
      const copy = table.ownerDocument.createElement(cell.tagName.toLowerCase()) as HTMLTableCellElement;
      copy.textContent = cell.textContent;
      copy.colSpan = cell.colSpan;
      copy.rowSpan = cell.rowSpan;
      const style = getComputedStyle(cell);
      for (const key of ["textAlign", "fontFamily", "fontSize", "fontWeight", "color", "backgroundColor", "padding", "border"] as const)
        copy.style[key] = style[key];
      target.appendChild(copy);
    }
  }
  return clean.outerHTML;
}
export async function tableToPng(table: HTMLTableElement): Promise<Blob> {
  const rect = table.getBoundingClientRect();
  if (!rect.width || !rect.height || rect.width * rect.height > 16_000_000) throw new Error("Table cannot be rendered at this size.");
  const canvas = table.ownerDocument.createElement("canvas");
  const scale = Math.min(2, table.ownerDocument.defaultView?.devicePixelRatio ?? 1);
  canvas.width = Math.ceil(rect.width * scale);
  canvas.height = Math.ceil(rect.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is unavailable.");
  context.scale(scale, scale);
  let background = "#1c1c1c";
  for (let node: HTMLElement | null = table; node; node = node.parentElement) {
    const color = getComputedStyle(node).backgroundColor;
    if (color && color !== "rgba(0, 0, 0, 0)" && color !== "transparent") {
      background = color;
      break;
    }
  }
  context.fillStyle = background;
  context.fillRect(0, 0, rect.width, rect.height);
  for (const row of table.rows)
    for (const cell of row.cells) {
      const box = cell.getBoundingClientRect(),
        css = getComputedStyle(cell);
      const x = box.left - rect.left,
        y = box.top - rect.top;
      context.save();
      context.beginPath();
      context.rect(x, y, box.width, box.height);
      context.clip();
      context.fillStyle = css.backgroundColor;
      context.fillRect(x, y, box.width, box.height);
      context.strokeStyle = css.borderColor;
      context.strokeRect(x + 0.5, y + 0.5, box.width - 1, box.height - 1);
      context.fillStyle = css.color;
      context.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
      context.textBaseline = "middle";
      context.textAlign = css.textAlign === "right" ? "right" : css.textAlign === "center" ? "center" : "left";
      const pad = parseFloat(css.paddingLeft) || 8;
      const textX =
        context.textAlign === "right"
          ? x + box.width - (parseFloat(css.paddingRight) || 8)
          : context.textAlign === "center"
            ? x + box.width / 2
            : x + pad;
      context.fillText(cell.textContent ?? "", textX, y + box.height / 2, Math.max(0, box.width - pad * 2));
      context.restore();
    }
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("PNG export failed."))), "image/png"),
  );
}
export type TableCopyMenuProps = {
  tableRef?: RefObject<HTMLTableElement | null>;
  children?: ReactNode;
  className?: string;
  onCopied?: (format: TableCopyFormat) => void;
  onError?: (error: unknown) => void;
};
export function TableCopyMenu({ tableRef, children, className, onCopied, onError }: TableCopyMenuProps) {
  const root = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const alive = useRef(true);
  const sequence = useRef(0);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      clearTimeout(timer.current);
    };
  }, []);
  useEffect(() => {
    const area = tableRef?.current?.parentElement;
    const mark = () => {
      root.current?.toggleAttribute("data-table-active", area?.matches(":hover, :focus-within") ?? false);
    };
    area?.addEventListener("pointerenter", mark);
    area?.addEventListener("pointerleave", mark);
    area?.addEventListener("focusin", mark);
    area?.addEventListener("focusout", mark);
    return () => {
      area?.removeEventListener("pointerenter", mark);
      area?.removeEventListener("pointerleave", mark);
      area?.removeEventListener("focusin", mark);
      area?.removeEventListener("focusout", mark);
    };
  }, [tableRef]);
  const copy = async (format: TableCopyFormat) => {
    const id = ++sequence.current;
    const table = tableRef?.current ?? root.current?.querySelector("table");
    if (!table) return;
    try {
      setError("");
      if (format === "markdown" || format === "csv")
        await navigator.clipboard.writeText(format === "markdown" ? tableToMarkdown(table) : tableToCsv(table));
      else {
        // HTML carries a Markdown text/plain twin, so a plain-text target still
        // gets a clean table.
        const item: Record<string, Blob | Promise<Blob>> =
          format === "html"
            ? { "text/html": new Blob([tableToHtml(table)], { type: "text/html" }), "text/plain": new Blob([tableToMarkdown(table)], { type: "text/plain" }) }
            : { "image/png": tableToPng(table) };
        await navigator.clipboard.write([new ClipboardItem(item)]);
      }
      if (!alive.current || sequence.current !== id) return;
      setCopied(true);
      onCopied?.(format);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1200);
    } catch (failure) {
      if (alive.current && sequence.current === id) {
        setError("Copy failed");
        onError?.(failure);
      }
    }
  };
  return (
    <div ref={root} className={cx("dl-table-copy", className)}>
      {children}
      <Menu>
        <MenuTrigger className="dl-table-copy-trigger" aria-label={copied ? "Copied" : "Copy table"}>
          {copied ? (
            <CheckGlyph />
          ) : (
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <rect x="8" y="8" width="12" height="12" rx="2" />
              <path d="M16 8V4H4v12h4" />
            </svg>
          )}
          <span className="dl-table-copy-label" aria-hidden="true">{copied ? "Copied" : "Copy table"}</span>
        </MenuTrigger>
        <MenuContent>
          {(
            [
              ["markdown", "Markdown"],
              ["csv", "CSV"],
              ["html", "HTML"],
              ["png", "PNG"],
            ] as const
          ).map(([format, label]) => (
            <MenuItem
              key={format}
              onClick={() => {
                void copy(format);
              }}
            >
              Copy as {label}
            </MenuItem>
          ))}
        </MenuContent>
      </Menu>
      <span className="dl-table-copy-status" aria-live="polite">
        {error || (copied ? "Copied" : "")}
      </span>
    </div>
  );
}

import { type ReactNode, type RefObject } from "react";
export type TableCopyFormat = "markdown" | "csv" | "html" | "png";
export declare function tableRows(table: HTMLTableElement): string[][];
export declare function tableToMarkdown(table: HTMLTableElement): string;
export declare function tableToCsv(table: HTMLTableElement): string;
export declare function tableToHtml(table: HTMLTableElement): string;
export declare function tableToPng(table: HTMLTableElement): Promise<Blob>;
export type TableCopyMenuProps = {
    tableRef?: RefObject<HTMLTableElement | null>;
    children?: ReactNode;
    className?: string;
    onCopied?: (format: TableCopyFormat) => void;
    onError?: (error: unknown) => void;
};
export declare function TableCopyMenu({ tableRef, children, className, onCopied, onError }: TableCopyMenuProps): import("react").JSX.Element;
//# sourceMappingURL=table-copy-menu.d.ts.map
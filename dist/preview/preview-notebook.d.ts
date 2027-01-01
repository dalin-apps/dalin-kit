/**
 * A Jupyter notebook as cells (0.37): markdown, code with its run count,
 * and each code cell's outputs as text or a picture. Outputs that are HTML
 * or script show their plain text instead, so nothing in a notebook runs.
 */
export type NotebookOutput = {
    kind: "text";
    text: string;
    error?: boolean;
} | {
    kind: "image";
    src: string;
};
export type NotebookCell = {
    kind: "markdown" | "code" | "raw";
    source: string;
    count: number | null;
    outputs: NotebookOutput[];
};
export type Notebook = {
    language: string;
    cells: NotebookCell[];
};
/** Reads an .ipynb file (nbformat 4, and the cells of 3's first worksheet). */
export declare function readNotebook(json: string): Notebook;
//# sourceMappingURL=preview-notebook.d.ts.map
/**
 * A Jupyter notebook as cells (0.37): markdown, code with its run count,
 * and each code cell's outputs as text or a picture. Outputs that are HTML
 * or script show their plain text instead, so nothing in a notebook runs.
 */

export type NotebookOutput = { kind: "text"; text: string; error?: boolean } | { kind: "image"; src: string };
export type NotebookCell = { kind: "markdown" | "code" | "raw"; source: string; count: number | null; outputs: NotebookOutput[] };
export type Notebook = { language: string; cells: NotebookCell[] };

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp", "image/svg+xml"];
const MAX_CELLS = 2000;

type Json = Record<string, unknown>;
const lines = (value: unknown) => (Array.isArray(value) ? value.join("") : typeof value === "string" ? value : "");
const stripAnsi = (text: string) => text.replace(/\u001b\[[0-9;]*[A-Za-z]/g, "");

function picture(data: Json): NotebookOutput | null {
  const mime = IMAGE_TYPES.find((type) => data[type] !== undefined);
  if (!mime) return null;
  if (mime === "image/svg+xml") return { kind: "image", src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(lines(data[mime]))}` };
  return { kind: "image", src: `data:${mime};base64,${lines(data[mime]).replace(/\s+/g, "")}` };
}

/** What a result or a display shows: its picture, else its plain text. */
function display(raw: Json): NotebookOutput | null {
  const data = (raw.data ?? {}) as Json;
  const text = lines(data["text/plain"]);
  return picture(data) ?? (text ? { kind: "text", text } : null);
}

const OUTPUTS: Record<string, (raw: Json) => NotebookOutput | null> = {
  stream: (raw) => ({ kind: "text", text: lines(raw.text), error: raw.name === "stderr" }),
  error: (raw) => ({ kind: "text", text: stripAnsi(Array.isArray(raw.traceback) ? raw.traceback.join("\n") : `${raw.ename}: ${raw.evalue}`), error: true }),
  execute_result: display,
  display_data: display,
};

function output(raw: Json): NotebookOutput | null {
  return OUTPUTS[String(raw.output_type)]?.(raw) ?? null;
}

/** Reads an .ipynb file (nbformat 4, and the cells of 3's first worksheet). */
export function readNotebook(json: string): Notebook {
  let doc: Json;
  try {
    doc = JSON.parse(json) as Json;
  } catch {
    throw new Error("This notebook isn't valid JSON");
  }
  const meta = (doc.metadata ?? {}) as Json;
  const language = String(((meta.language_info ?? {}) as Json).name ?? ((meta.kernelspec ?? {}) as Json).language ?? "");
  const worksheets = doc.worksheets as Json[] | undefined;
  const raw = (Array.isArray(doc.cells) ? doc.cells : worksheets?.[0]?.cells) as Json[] | undefined;
  if (!Array.isArray(raw)) throw new Error("This notebook has no cells");
  const cells = raw.slice(0, MAX_CELLS).map((cell): NotebookCell => {
    const kind = cell.cell_type === "markdown" || cell.cell_type === "code" ? cell.cell_type : "raw";
    const count = typeof cell.execution_count === "number" ? cell.execution_count : typeof cell.prompt_number === "number" ? cell.prompt_number : null;
    const outputs = Array.isArray(cell.outputs) ? (cell.outputs as Json[]).map(output).filter((o): o is NotebookOutput => o !== null) : [];
    return { kind, source: lines(cell.source ?? cell.input), count, outputs };
  });
  return { language, cells };
}

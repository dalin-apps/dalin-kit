export type PreviewKind = "image" | "pdf" | "text" | "markdown" | "csv" | "docx" | "xlsx" | "pptx" | "zip";

const extensions: Record<string, PreviewKind> = {
  docx: "docx", xlsx: "xlsx", pptx: "pptx", zip: "zip", csv: "csv", tsv: "csv",
  md: "markdown", markdown: "markdown", heic: "image", heif: "image", tif: "image", tiff: "image",
};
const textExtensions = new Set("txt log json jsonl ndjson xml yaml yml toml ini conf cfg env css js jsx ts tsx py rb rs go java c h cpp sh bash sql html htm svg vue svelte diff patch rtf".split(" "));
const types: Record<string, PreviewKind> = {
  "application/pdf": "pdf", "application/zip": "zip", "application/x-zip-compressed": "zip",
  "text/csv": "csv", "text/tab-separated-values": "csv", "text/markdown": "markdown",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
};

export function previewKind(name: string, mime: string | null): PreviewKind | null {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (Object.hasOwn(extensions, ext) && extensions[ext]) return extensions[ext];
  const type = mime?.split(";")[0]?.trim().toLowerCase() ?? "";
  if (Object.hasOwn(types, type) && types[type]) return types[type];
  if (type.startsWith("image/")) return "image";
  if (type.startsWith("text/") || textExtensions.has(ext) || /(?:json|xml)$/.test(type)) return "text";
  return null;
}

export function comparable(name: string, mime: string | null): boolean {
  return ["text", "markdown", "csv"].includes(previewKind(name, mime) ?? "");
}

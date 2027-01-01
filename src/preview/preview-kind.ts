/**
 * Which view draws a file. 0.37 adds every kind T3 Code previews that the
 * kit lacked: audio, video, HTML, fonts, Mermaid diagrams, tar archives,
 * SQLite databases, OpenDocument files, RTF, EPUB books and notebooks.
 */
export type PreviewKind =
  | "image"
  | "pdf"
  | "text"
  | "markdown"
  | "csv"
  | "docx"
  | "xlsx"
  | "pptx"
  | "zip"
  | "audio"
  | "video"
  | "html"
  | "font"
  | "mermaid"
  | "tar"
  | "sqlite"
  | "odt"
  | "ods"
  | "odp"
  | "rtf"
  | "epub"
  | "ipynb";

const byExtension = (kind: PreviewKind, list: string) => list.split(" ").map((ext) => [ext, kind] as const);

const extensions: Record<string, PreviewKind> = Object.fromEntries([
  // Macro-enabled files and templates open as their plain format. A preview never runs a macro.
  ...byExtension("docx", "docx docm dotx dotm"),
  ...byExtension("xlsx", "xlsx xlsm xltx xltm"),
  ...byExtension("pptx", "pptx pptm ppsx ppsm potx potm"),
  ...byExtension("zip", "zip jar"),
  ...byExtension("csv", "csv tsv"),
  ...byExtension("markdown", "md markdown mdown mkd"),
  ...byExtension("image", "heic heif tif tiff"),
  ...byExtension("audio", "mp3 m4a aac wav ogg oga opus flac weba"),
  ...byExtension("video", "mp4 m4v webm mov ogv"),
  ...byExtension("html", "html htm"),
  ...byExtension("font", "ttf otf woff woff2"),
  ...byExtension("mermaid", "mmd mermaid"),
  ...byExtension("tar", "tar tgz gz"),
  ...byExtension("sqlite", "sqlite sqlite3 db"),
  ...byExtension("odt", "odt"),
  ...byExtension("ods", "ods"),
  ...byExtension("odp", "odp"),
  ...byExtension("rtf", "rtf"),
  ...byExtension("epub", "epub"),
  ...byExtension("ipynb", "ipynb"),
]);
const textExtensions = new Set("txt log json jsonl ndjson xml yaml yml toml ini conf cfg env css js jsx ts tsx py rb rs go java c h cpp sh bash sql svg vue svelte diff patch".split(" "));
const types: Record<string, PreviewKind> = {
  "application/pdf": "pdf", "application/zip": "zip", "application/x-zip-compressed": "zip", "application/java-archive": "zip",
  "text/csv": "csv", "text/tab-separated-values": "csv", "text/markdown": "markdown",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "text/html": "html", "text/vnd.mermaid": "mermaid",
  "application/x-tar": "tar", "application/gzip": "tar", "application/x-gzip": "tar", "application/x-compressed-tar": "tar",
  "application/vnd.sqlite3": "sqlite", "application/x-sqlite3": "sqlite",
  "application/vnd.oasis.opendocument.text": "odt",
  "application/vnd.oasis.opendocument.spreadsheet": "ods",
  "application/vnd.oasis.opendocument.presentation": "odp",
  "application/rtf": "rtf", "text/rtf": "rtf",
  "application/epub+zip": "epub", "application/x-ipynb+json": "ipynb",
  "application/font-woff": "font",
};

export function previewKind(name: string, mime: string | null): PreviewKind | null {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (Object.hasOwn(extensions, ext) && extensions[ext]) return extensions[ext];
  const type = mime?.split(";")[0]?.trim().toLowerCase() ?? "";
  if (Object.hasOwn(types, type) && types[type]) return types[type];
  if (type.startsWith("image/")) return "image";
  if (type.startsWith("audio/")) return "audio";
  if (type.startsWith("video/")) return "video";
  if (type.startsWith("font/")) return "font";
  if (type.startsWith("text/") || textExtensions.has(ext) || /(?:json|xml)$/.test(type)) return "text";
  return null;
}

export function comparable(name: string, mime: string | null): boolean {
  return ["text", "markdown", "csv"].includes(previewKind(name, mime) ?? "");
}

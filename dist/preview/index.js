"use client";
import { jsx as _jsx } from "react/jsx-runtime";
import { useCallback, useState } from "react";
import { DocxDoc, ImageDoc, PptxDoc, TextCsvMarkdownDoc, XlsxDoc, ZipDoc } from "./preview-doc-views.js";
import { AudioDoc, EpubDoc, FontDoc, HtmlDoc, MermaidDoc, NotebookDoc, OdpDoc, OdsDoc, OdtDoc, RtfDoc, SqliteDoc, VideoDoc } from "./preview-more-views.js";
export { previewKind, comparable } from "./preview-kind.js";
export * from "./image-stage.js";
export { PasswordPrompt, usePdfPassword } from "./preview-password.js";
export { isEncryptedOffice, isEncryptedPdf, PasswordError } from "./preview-lock.js";
/** The kinds that need nothing but the file (0.37). */
const VIEWS = {
    docx: DocxDoc,
    xlsx: XlsxDoc,
    pptx: PptxDoc,
    audio: AudioDoc,
    video: VideoDoc,
    html: HtmlDoc,
    font: FontDoc,
    mermaid: MermaidDoc,
    sqlite: SqliteDoc,
    odt: OdtDoc,
    ods: OdsDoc,
    odp: OdpDoc,
    rtf: RtfDoc,
    epub: EpubDoc,
    ipynb: NotebookDoc,
};
export function PreviewBody(props) {
    return _jsx(Content, { ...props }, JSON.stringify([props.url, props.kind, props.name]));
}
function Content({ kind, url, name, fallback, pdf, imageSet, onMarkupDone, onMarkingChange }) {
    const [failure, setFailure] = useState(null);
    const onFail = useCallback((reason) => setFailure(reason), []);
    if (failure)
        return (fallback ?? _jsx("div", { className: "mv-doc-note", children: typeof failure === "string" ? failure : "Couldn't load this file" }));
    const source = { url, name, onFail };
    switch (kind) {
        case "image":
            return _jsx(ImageDoc, { ...source, set: imageSet, onMarkupDone: onMarkupDone, onMarkingChange: onMarkingChange });
        case "pdf":
            return pdf ? pdf(url, onFail) : _jsx("iframe", { title: name, sandbox: "", src: url, className: "mv-doc" });
        case "text":
        case "markdown":
        case "csv":
            return _jsx(TextCsvMarkdownDoc, { kind: kind, ...source });
        case "zip":
        case "tar":
            return (_jsx(ZipDoc, { ...source, op: kind, renderMember: (member) => _jsx(PreviewBody, { kind: member.kind, url: member.url, name: member.name, pdf: pdf }) }));
        default: {
            const View = VIEWS[kind];
            return _jsx(View, { ...source });
        }
    }
}
//# sourceMappingURL=index.js.map
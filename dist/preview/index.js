"use client";
import { jsx as _jsx } from "react/jsx-runtime";
import { useCallback, useState } from "react";
import { DocxDoc, ImageDoc, PptxDoc, TextCsvMarkdownDoc, XlsxDoc, ZipDoc } from "./preview-doc-views.js";
export { previewKind, comparable } from "./preview-kind.js";
export * from "./image-stage.js";
export { PasswordPrompt, usePdfPassword } from "./preview-password.js";
export { isEncryptedOffice, isEncryptedPdf, PasswordError } from "./preview-lock.js";
export function PreviewBody(props) {
    return _jsx(Content, { ...props }, JSON.stringify([props.url, props.kind, props.name]));
}
function Content({ kind, url, name, fallback, pdf, imageSet }) {
    const [failure, setFailure] = useState(null);
    const onFail = useCallback((reason) => setFailure(reason), []);
    if (failure)
        return (fallback ?? _jsx("div", { className: "mv-doc-note", children: typeof failure === "string" ? failure : "Couldn't load this file" }));
    const source = { url, name, onFail };
    switch (kind) {
        case "image":
            return _jsx(ImageDoc, { ...source, set: imageSet });
        case "pdf":
            return pdf ? pdf(url, onFail) : _jsx("iframe", { title: name, sandbox: "", src: url, className: "mv-doc" });
        case "text":
        case "markdown":
        case "csv":
            return _jsx(TextCsvMarkdownDoc, { kind: kind, ...source });
        case "docx":
            return _jsx(DocxDoc, { ...source });
        case "xlsx":
            return _jsx(XlsxDoc, { ...source });
        case "pptx":
            return _jsx(PptxDoc, { ...source });
        case "zip":
            return (_jsx(ZipDoc, { ...source, renderMember: (member) => _jsx(PreviewBody, { kind: member.kind, url: member.url, name: member.name, pdf: pdf }) }));
    }
}
//# sourceMappingURL=index.js.map
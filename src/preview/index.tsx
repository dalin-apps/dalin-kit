"use client";
import { useCallback, useState, type ReactNode } from "react";
import { DocxDoc, ImageDoc, PptxDoc, TextCsvMarkdownDoc, XlsxDoc, ZipDoc, type ImageSet } from "./preview-doc-views.js";
import type { PreviewKind } from "./preview-kind.js";
export { previewKind, comparable, type PreviewKind } from "./preview-kind.js";
export type { ImageSet } from "./preview-doc-views.js";
export * from "./image-stage.js";
export { PasswordPrompt, usePdfPassword } from "./preview-password.js";
export { isEncryptedOffice, isEncryptedPdf, PasswordError } from "./preview-lock.js";

type Props = {
  kind: PreviewKind;
  url: string;
  name: string;
  fallback?: ReactNode;
  pdf?: (url: string, onFail: (reason: string | true) => void) => ReactNode;
  /** The pictures an image steps through with the side arrows and the pager (0.35). */
  imageSet?: ImageSet;
};
export function PreviewBody(props: Props) {
  return <Content key={JSON.stringify([props.url, props.kind, props.name])} {...props} />;
}

function Content({ kind, url, name, fallback, pdf, imageSet }: Props) {
  const [failure, setFailure] = useState<string | true | null>(null);
  const onFail = useCallback((reason: string | true) => setFailure(reason), []);
  if (failure)
    return (
      fallback ?? <div className="mv-doc-note">{typeof failure === "string" ? failure : "Couldn't load this file"}</div>
    );
  const source = { url, name, onFail };
  switch (kind) {
    case "image":
      return <ImageDoc {...source} set={imageSet} />;
    case "pdf":
      return pdf ? pdf(url, onFail) : <iframe title={name} sandbox="" src={url} className="mv-doc" />;
    case "text":
    case "markdown":
    case "csv":
      return <TextCsvMarkdownDoc kind={kind} {...source} />;
    case "docx":
      return <DocxDoc {...source} />;
    case "xlsx":
      return <XlsxDoc {...source} />;
    case "pptx":
      return <PptxDoc {...source} />;
    case "zip":
      return (
        <ZipDoc
          {...source}
          renderMember={(member) => <PreviewBody kind={member.kind} url={member.url} name={member.name} pdf={pdf} />}
        />
      );
  }
}

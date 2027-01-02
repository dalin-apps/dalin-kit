"use client";
import { useCallback, useState, type ReactNode } from "react";
import { DocxDoc, ImageDoc, PptxDoc, TextCsvMarkdownDoc, XlsxDoc, ZipDoc, type ImageMarkup, type ImageSet } from "./preview-doc-views.js";
import type { PreviewKind } from "./preview-kind.js";
import { AudioDoc, EpubDoc, FontDoc, HtmlDoc, MermaidDoc, NotebookDoc, OdpDoc, OdsDoc, OdtDoc, RtfDoc, SqliteDoc, VideoDoc } from "./preview-more-views.js";
export { previewKind, comparable, type PreviewKind } from "./preview-kind.js";
export type { ImageMarkup, ImageSet } from "./preview-doc-views.js";
export type { MarkupCopy, MarkupDone } from "./image-markup-view.js";
export * from "./image-stage.js";
export { PasswordPrompt, usePdfPassword } from "./preview-password.js";
export { isEncryptedOffice, isEncryptedPdf, PasswordError } from "./preview-lock.js";

type Source = { url: string; name: string; onFail: (reason: string | true) => void };
/** The kinds that need nothing but the file (0.37). */
const VIEWS: Record<Exclude<PreviewKind, "image" | "pdf" | "text" | "markdown" | "csv" | "zip" | "tar">, (source: Source) => ReactNode> = {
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

type Props = {
  kind: PreviewKind;
  url: string;
  name: string;
  fallback?: ReactNode;
  pdf?: (url: string, onFail: (reason: string | true) => void) => ReactNode;
  /** The pictures an image steps through with the side arrows and the pager (0.35). */
  imageSet?: ImageSet;
} & ImageMarkup;
export function PreviewBody(props: Props) {
  return <Content key={JSON.stringify([props.url, props.kind, props.name])} {...props} />;
}

function Content({ kind, url, name, fallback, pdf, imageSet, onMarkupDone, onMarkingChange }: Props) {
  const [failure, setFailure] = useState<string | true | null>(null);
  const onFail = useCallback((reason: string | true) => setFailure(reason), []);
  if (failure)
    return (
      fallback ?? <div className="mv-doc-note">{typeof failure === "string" ? failure : "Couldn't load this file"}</div>
    );
  const source = { url, name, onFail };
  switch (kind) {
    case "image":
      return <ImageDoc {...source} set={imageSet} onMarkupDone={onMarkupDone} onMarkingChange={onMarkingChange} />;
    case "pdf":
      return pdf ? pdf(url, onFail) : <iframe title={name} sandbox="" src={url} className="mv-doc" />;
    case "text":
    case "markdown":
    case "csv":
      return <TextCsvMarkdownDoc kind={kind} {...source} />;
    case "zip":
    case "tar":
      return (
        <ZipDoc
          {...source}
          op={kind}
          renderMember={(member) => <PreviewBody kind={member.kind} url={member.url} name={member.name} pdf={pdf} />}
        />
      );
    default: {
      const View = VIEWS[kind];
      return <View {...source} />;
    }
  }
}

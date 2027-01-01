/**
 * An EPUB book (0.37): its title, its chapters in reading order, and each
 * chapter as one self-contained HTML page. Pictures and stylesheets from
 * the book are written into the page, scripts are dropped, and the page is
 * drawn in a sandboxed frame that may load nothing from the network.
 */
import type JSZip from "jszip";
export type EpubBook = {
    title: string;
    chapters: Array<{
        path: string;
        title: string;
    }>;
};
/** Resolves `href` against the folder of `from`, inside the book. Null for a link that leaves it. */
export declare function resolvePath(from: string, href: string): string | null;
/** Reads the book's package: container.xml to the OPF, then its manifest and spine. */
export declare function readEpub(zip: JSZip): Promise<EpubBook>;
/**
 * One chapter as a page that stands alone: its pictures as data URLs, its
 * stylesheets inline, no scripts, and a policy that refuses the network.
 */
export declare function epubChapter(zip: JSZip, path: string): Promise<string>;
//# sourceMappingURL=preview-epub.d.ts.map
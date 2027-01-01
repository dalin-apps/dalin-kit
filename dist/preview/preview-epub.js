import { memberBlob } from "./preview-office.js";
const MAX_INLINE = 4 * 1024 * 1024;
const attr = (tag, name) => new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i").exec(tag)?.slice(2).find((v) => v !== undefined);
const unescapeXml = (text) => text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
/** Resolves `href` against the folder of `from`, inside the book. Null for a link that leaves it. */
export function resolvePath(from, href) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("/"))
        return null;
    const parts = from.split("/").slice(0, -1);
    for (const part of decodeURIComponent(href.split("#")[0].split("?")[0]).split("/")) {
        if (part === "..") {
            if (!parts.length)
                return null;
            parts.pop();
        }
        else if (part && part !== ".")
            parts.push(part);
    }
    return parts.join("/");
}
async function text(zip, path) {
    return (await memberBlob(zip, path)).text();
}
/** Reads the book's package: container.xml to the OPF, then its manifest and spine. */
export async function readEpub(zip) {
    const container = await text(zip, "META-INF/container.xml");
    const opfPath = attr(/<rootfile\b[^>]*>/i.exec(container)?.[0] ?? "", "full-path");
    if (!opfPath)
        throw new Error("This book has no package file");
    const opf = await text(zip, opfPath);
    const manifest = new Map();
    for (const [tag] of opf.matchAll(/<(?:\w+:)?item\b[^>]*>/gi)) {
        const id = attr(tag, "id");
        const href = attr(tag, "href");
        if (id && href)
            manifest.set(id, { href: unescapeXml(href), type: attr(tag, "media-type") ?? "" });
    }
    const title = unescapeXml(/<dc:title\b[^>]*>([^<]*)<\/dc:title>/i.exec(opf)?.[1]?.trim() ?? "");
    const chapters = [];
    for (const [tag] of opf.matchAll(/<(?:\w+:)?itemref\b[^>]*>/gi)) {
        const item = manifest.get(attr(tag, "idref") ?? "");
        const path = item && resolvePath(opfPath, item.href);
        if (path && /html|xml/.test(item.type))
            chapters.push({ path, title: "" });
    }
    if (!chapters.length)
        throw new Error("This book has no chapters");
    return { title, chapters };
}
const MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", avif: "image/avif" };
async function dataUrl(zip, path) {
    const type = MIME[path.split(".").pop()?.toLowerCase() ?? ""];
    const entry = zip.file(path);
    if (!type || !entry)
        return null;
    const bytes = await entry.async("uint8array");
    if (bytes.length > MAX_INLINE)
        return null;
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000)
        binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return `data:${type};base64,${btoa(binary)}`;
}
/** A stylesheet with its `url()` pictures written in, and fonts and imports left out. */
async function stylesheet(zip, path, css) {
    let out = css.replace(/@import[^;]*;/gi, "");
    for (const m of [...out.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi)]) {
        const target = resolvePath(path, m[2]);
        const url = target ? await dataUrl(zip, target) : null;
        out = out.replace(m[0], url ? `url("${url}")` : "none");
    }
    return out;
}
/** The book's stylesheets a chapter links to, written inline. */
async function linkedStyles(zip, path, html) {
    const styles = [];
    for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
        const href = attr(tag, "href");
        const target = href && /stylesheet/i.test(attr(tag, "rel") ?? "") ? resolvePath(path, href) : null;
        if (target && zip.file(target))
            styles.push(await stylesheet(zip, target, await text(zip, target)));
    }
    return styles;
}
const PICTURE = /\.(png|jpe?g|gif|webp|svg|avif)$/i;
/** Every picture a chapter points at, as a data URL. A link that leaves the book, or to anything but a picture, is emptied or kept. */
async function inlinePictures(zip, path, html) {
    let out = html;
    for (const [whole, name, quote, value] of [...html.matchAll(/\b(src|xlink:href|href)\s*=\s*(["'])([^"']*)\2/gi)]) {
        if (name.toLowerCase() === "href" && !PICTURE.test(value))
            continue;
        const target = resolvePath(path, unescapeXml(value));
        const url = target ? await dataUrl(zip, target) : null;
        out = out.replace(whole, `${name}=${quote}${url ?? ""}${quote}`);
    }
    return out;
}
const PAGE_HEAD = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><style>body{margin:0;padding:32px max(24px,calc(50% - 320px));font:17px/1.6 Georgia,serif;color:#1c1c1c;background:#fff}img,svg{max-width:100%;height:auto}</style>`;
/**
 * One chapter as a page that stands alone: its pictures as data URLs, its
 * stylesheets inline, no scripts, and a policy that refuses the network.
 */
export async function epubChapter(zip, path) {
    const source = (await text(zip, path)).replace(/<script\b[\s\S]*?<\/script\s*>/gi, "").replace(/<\?xml[^>]*>/, "");
    const styles = await linkedStyles(zip, path, source);
    const html = await inlinePictures(zip, path, source.replace(/<link\b[^>]*>/gi, ""));
    const head = PAGE_HEAD + styles.map((s) => `<style>${s}</style>`).join("");
    return /<head\b[^>]*>/i.test(html) ? html.replace(/<head\b[^>]*>/i, (m) => m + head) : head + html;
}
//# sourceMappingURL=preview-epub.js.map
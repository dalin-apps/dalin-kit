import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import { MAX_MEMBER_BYTES, safeMember } from "./preview-data.js";
const obj = (v) => (v && typeof v === "object" ? v : {});
const many = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]).map(obj);
const parser = new XMLParser({
    ignoreAttributes: false,
    removeNSPrefix: true,
    parseTagValue: false,
    processEntities: true,
    htmlEntities: false,
});
export async function openArchive(bytes) {
    const zip = await JSZip.loadAsync(await bytes.arrayBuffer());
    const entries = Object.values(zip.files);
    if (entries.length > 20_000)
        throw new Error("Archive has more than 20,000 entries");
    let total = 0;
    for (const entry of entries) {
        if (!safeMember(entry.unsafeOriginalName ?? entry.name)) {
            throw new Error("Archive contains an unsafe path");
        }
        total += memberSize(entry);
    }
    if (total > 256 * 1024 * 1024)
        throw new Error("Expanded archive exceeds 256 MB");
    return zip;
}
export function memberSize(entry) {
    return entry._data?.uncompressedSize ?? 0;
}
export async function memberBlob(zip, name) {
    const entry = zip.file(name);
    if (!entry || !safeMember(name))
        throw new Error("Archive member is missing");
    if (memberSize(entry) > MAX_MEMBER_BYTES)
        throw new Error("Archive member exceeds 16 MB");
    return new Blob([await entry.async("arraybuffer")]);
}
async function xml(zip, name) {
    if (!zip.file(name))
        return {};
    const text = await (await memberBlob(zip, name)).text();
    if (/<!DOCTYPE|<!ENTITY/i.test(text))
        throw new Error("Document entities are unsupported");
    // Preserve relationship attributes (r:id, r:embed) before stripping namespaces so
    // elements like <p:sldId id="256" r:id="rId2"/> never lose r:id regardless of order.
    const normalized = text.replace(/\br:(id|embed)=/g, "rel_$1=");
    return obj(parser.parse(normalized));
}
function plain(value) {
    if (value == null)
        return "";
    if (typeof value !== "object")
        return String(value);
    if (Array.isArray(value))
        return value.map(plain).join("");
    const record = obj(value);
    if (record.t !== undefined)
        return plain(record.t);
    return Object.entries(record)
        .filter(([key]) => !key.startsWith("@"))
        .map(([, v]) => plain(v))
        .join("");
}
function columnOf(address) {
    let column = 0;
    for (const letter of address.match(/^[A-Z]+/)?.[0] ?? "A") {
        column = column * 26 + letter.charCodeAt(0) - 64;
    }
    return column - 1;
}
function partPath(base, target) {
    const parts = target.startsWith("/") ? [] : base.split("/").slice(0, -1);
    for (const part of target.split("/")) {
        if (part === "..")
            parts.pop();
        else if (part && part !== ".")
            parts.push(part);
    }
    return parts.join("/");
}
async function relationships(zip, base) {
    const at = base.lastIndexOf("/");
    const relsPath = at >= 0 ? `${base.slice(0, at)}/_rels/${base.slice(at + 1)}.rels` : `_rels/${base}.rels`;
    const rels = await xml(zip, relsPath);
    return new Map(many(obj(rels.Relationships).Relationship)
        .filter((r) => r["@_TargetMode"] !== "External")
        .map((r) => [String(r["@_Id"]), partPath(base, String(r["@_Target"]))]));
}
function cellValue(cell, shared) {
    const raw = String(cell.v ?? "");
    const type = cell["@_t"];
    if (type === "s")
        return shared[Number(raw)] ?? raw;
    if (type === "inlineStr")
        return plain(cell.is);
    if (type === "b")
        return raw === "1" ? "TRUE" : "FALSE";
    return raw;
}
function parseSheetRow(row, shared) {
    const values = [];
    let nextCol = 0;
    for (const cell of many(row.c)) {
        const column = cell["@_r"] ? columnOf(String(cell["@_r"])) : nextCol;
        nextCol = column + 1;
        if (column >= 0 && column < 512)
            values[column] = cellValue(cell, shared);
    }
    return values;
}
async function readWorksheet(zip, path, name, shared) {
    const data = obj((await xml(zip, path)).worksheet);
    const rows = [];
    let columns = 0;
    for (const row of many(obj(data.sheetData).row).slice(0, 100_000)) {
        const values = parseSheetRow(row, shared);
        columns = Math.max(columns, values.length);
        const rowIndex = Number(row["@_r"] ?? rows.length + 1) - 1;
        if (rowIndex >= 0 && rowIndex < 100_000)
            rows[rowIndex] = values;
    }
    return { name, rows: Array.from(rows, (r) => r ?? []), columns };
}
export async function readWorkbook(zip) {
    const workbook = await xml(zip, "xl/workbook.xml");
    const rels = await relationships(zip, "xl/workbook.xml");
    const shared = many(obj((await xml(zip, "xl/sharedStrings.xml")).sst).si).map(plain);
    const sheets = [];
    for (const sheet of many(obj(obj(workbook.workbook).sheets).sheet).slice(0, 100)) {
        const path = rels.get(String(sheet["@_rel_id"] ?? sheet["@_id"] ?? ""));
        if (!path)
            continue;
        const name = String(sheet["@_name"] ?? `Sheet ${sheets.length + 1}`);
        sheets.push(await readWorksheet(zip, path, name, shared));
    }
    return sheets;
}
function position(shape) {
    const transform = obj(obj(shape.spPr).xfrm);
    const off = obj(transform.off);
    const ext = obj(transform.ext);
    return {
        x: Number(off["@_x"] ?? 0),
        y: Number(off["@_y"] ?? 0),
        width: Number(ext["@_cx"] ?? 1),
        height: Number(ext["@_cy"] ?? 1),
    };
}
async function slideShapes(zip, path) {
    const slide = obj((await xml(zip, path)).sld);
    const tree = obj(obj(slide.cSld).spTree);
    const rels = await relationships(zip, path);
    const shapes = many(tree.sp).map((shape) => {
        const paragraphs = many(obj(shape.txBody).p);
        const text = paragraphs.map(plain).join("\n");
        const firstRun = many(paragraphs[0]?.r)[0];
        const szRaw = obj(firstRun?.rPr)["@_sz"] ?? obj(paragraphs[0]?.endParaRPr)["@_sz"] ?? 2400;
        return {
            ...position(shape),
            text,
            size: Number(szRaw) / 100,
        };
    });
    for (const picture of many(tree.pic)) {
        const blip = obj(obj(picture.blipFill).blip);
        const embedId = String(blip["@_rel_embed"] ?? blip["@_embed"] ?? "");
        const imagePath = rels.get(embedId);
        if (imagePath)
            shapes.push({ ...position(picture), image: await memberBlob(zip, imagePath) });
    }
    return shapes;
}
export async function readPresentation(zip) {
    const data = obj((await xml(zip, "ppt/presentation.xml")).presentation);
    const size = obj(data.sldSz);
    const rels = await relationships(zip, "ppt/presentation.xml");
    const slides = [];
    for (const id of many(obj(data.sldIdLst).sldId).slice(0, 500)) {
        const relId = String(id["@_rel_id"] ?? id["@_id"] ?? "");
        const path = rels.get(relId);
        if (path) {
            slides.push({
                width: Number(size["@_cx"] ?? 12192000),
                height: Number(size["@_cy"] ?? 6858000),
                shapes: await slideShapes(zip, path),
            });
        }
    }
    return slides;
}
//# sourceMappingURL=preview-office.js.map
/**
 * Rich Text Format as plain paragraphs (0.37). The preview shows the words
 * and their paragraphs, and leaves out fonts, colours and pictures.
 */
/** Groups that hold no body text. A group opened with `\*` is skipped as well. */
const SKIP = new Set("fonttbl colortbl stylesheet info pict object header headerl headerr headerf footer footerl footerr footerf listtable listoverridetable revtbl rsidtbl generator xmlnstbl themedata colorschememapping datastore latentstyles pgdsctbl fldinst".split(" "));
/** Control words that stand for a character. */
const WORDS = {
    par: "\n", line: "\n", sect: "\n", page: "\n", row: "\n", tab: "\t", cell: "\t",
    emdash: "\u2014", endash: "\u2013", bullet: "\u2022",
    lquote: "\u2018", rquote: "\u2019", ldblquote: "\u201c", rdblquote: "\u201d",
};
const cp1252 = new TextDecoder("windows-1252");
/** The reader's state as it walks the tokens: the open groups, the words so far and the fallback characters still to skip. */
class RtfReader {
    stack = [];
    group = { skip: false, uc: 1 };
    out = "";
    /** After `\uN`, the next `uc` characters are a fallback for older readers, and are dropped. */
    pendingSkip = 0;
    first = true;
    emit(text) {
        if (this.group.skip)
            return;
        const drop = Math.min(this.pendingSkip, text.length);
        this.pendingSkip -= drop;
        this.out += text.slice(drop);
    }
    brace(brace) {
        if (brace === "{") {
            this.stack.push(this.group);
            this.group = { ...this.group };
            this.first = true;
        }
        else
            this.group = this.stack.pop() ?? this.group;
    }
    symbol(symbol, opening) {
        if (symbol === "*" && opening)
            this.group.skip = true;
        else if (symbol === "~")
            this.emit("\u00a0");
        else if ("\\{}".includes(symbol))
            this.emit(symbol);
    }
    word(word, arg, opening) {
        if (opening && SKIP.has(word))
            this.group.skip = true;
        else if (Object.hasOwn(WORDS, word))
            this.emit(WORDS[word]);
        else if (word === "uc")
            this.group.uc = Number(arg ?? 1);
        else if (word === "u") {
            const code = Number(arg ?? 0);
            this.emit(String.fromCharCode(code < 0 ? code + 65536 : code));
            this.pendingSkip = this.group.uc;
        }
    }
    token([, word, arg, hex, symbol, brace, text]) {
        if (brace !== undefined)
            return this.brace(brace);
        const opening = this.first;
        this.first = false;
        if (text !== undefined)
            this.emit(text);
        else if (hex !== undefined)
            this.emit(cp1252.decode(Uint8Array.of(parseInt(hex, 16))));
        else if (symbol !== undefined)
            this.symbol(symbol, opening);
        else if (word !== undefined)
            this.word(word, arg, opening);
    }
}
const CONTROL = /\\([a-z]{1,32})(-?\d{1,10})? ?|\\'([0-9a-f]{2})|\\([^a-z])|([{}])|([^\\{}\r\n]+)|[\r\n]+/gi;
/** The paragraphs of an RTF document, in order. Empty paragraphs are kept, as blank lines. */
export function rtfParagraphs(rtf) {
    if (!rtf.startsWith("{\\rtf"))
        throw new Error("Not an RTF document");
    const reader = new RtfReader();
    for (const m of rtf.matchAll(CONTROL))
        reader.token(m);
    const paragraphs = reader.out.split("\n").map((p) => p.replace(/[ \t]+$/, ""));
    while (paragraphs.length && paragraphs.at(-1) === "")
        paragraphs.pop();
    return paragraphs;
}
//# sourceMappingURL=preview-rtf.js.map
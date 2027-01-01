/**
 * A Mermaid diagram rendered in the preview's worker (0.37). Mermaid 13
 * lays out with no page DOM, and the view shows the SVG as a picture, so
 * nothing in a diagram can run or reach the network.
 */
import mermaid from "mermaid";
const MAX_SOURCE = 256 * 1024;
let ready = false;
let count = 0;
export async function renderMermaid(source) {
    if (source.length > MAX_SOURCE)
        throw new Error("This diagram is too large to preview");
    if (!ready) {
        // Mermaid's neutral dark theme, the nearest to the family's greys.
        mermaid.initialize({ theme: "classic-dark" });
        ready = true;
    }
    try {
        const { svg } = await mermaid.render(`dl-diagram-${++count}`, source);
        return svg;
    }
    catch (error) {
        const message = error instanceof Error ? error.message.split("\n")[0] : "";
        throw new Error(message ? `This diagram has an error: ${message}` : "This diagram couldn't be drawn");
    }
}
//# sourceMappingURL=preview-mermaid.js.map
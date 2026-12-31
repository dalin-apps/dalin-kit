import { reducesMotion } from "./motion.js";
const groups = new WeakMap();
export function observeVisibleAnimation(element, willChange = "transform") {
    const doc = element.ownerDocument;
    let group = groups.get(doc);
    if (!group) {
        const entries = new Map();
        const refresh = () => {
            for (const [node, entry] of entries) {
                const running = entry.intersecting && !doc.hidden && !reducesMotion();
                node.style.setProperty("--visible-animation-state", running ? "running" : "paused");
                node.style.setProperty("--visible-animation-will-change", running ? entry.willChange : "auto");
            }
        };
        const observer = typeof IntersectionObserver === "undefined"
            ? null
            : new IntersectionObserver((records) => {
                for (const record of records) {
                    const entry = entries.get(record.target);
                    if (entry)
                        entry.intersecting = record.isIntersecting;
                }
                refresh();
            });
        const media = doc.defaultView?.matchMedia?.("(prefers-reduced-motion: reduce)");
        const mutation = typeof MutationObserver === "undefined" ? null : new MutationObserver(refresh);
        mutation?.observe(doc.documentElement, {
            attributes: true,
            subtree: true,
            attributeFilter: ["class", "data-dl-motion", "data-motion", "data-reduced-motion"],
        });
        doc.addEventListener("visibilitychange", refresh);
        media?.addEventListener("change", refresh);
        group = {
            observer,
            entries,
            refresh,
            dispose() {
                observer?.disconnect();
                mutation?.disconnect();
                doc.removeEventListener("visibilitychange", refresh);
                media?.removeEventListener("change", refresh);
            },
        };
        groups.set(doc, group);
    }
    const entry = {
        intersecting: !group.observer,
        willChange,
        state: element.style.getPropertyValue("--visible-animation-state"),
        previousChange: element.style.getPropertyValue("--visible-animation-will-change"),
    };
    group.entries.set(element, entry);
    group.observer?.observe(element);
    group.refresh();
    const active = group;
    return () => {
        active.observer?.unobserve(element);
        active.entries.delete(element);
        for (const [key, value] of [
            ["--visible-animation-state", entry.state],
            ["--visible-animation-will-change", entry.previousChange],
        ]) {
            if (value)
                element.style.setProperty(key, value);
            else
                element.style.removeProperty(key);
        }
        if (!active.entries.size) {
            active.dispose();
            groups.delete(doc);
        }
    };
}
//# sourceMappingURL=visible-animation.js.map
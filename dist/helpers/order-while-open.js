"use client";
import { useState } from "react";
export function keepOrder(items, order, key) {
    if (!order)
        return [...items];
    const rank = new Map(order.map((value, index) => [value, index]));
    return items
        .map((item, index) => ({ item, rank: rank.get(key(item)) ?? order.length + index }))
        .sort((a, b) => a.rank - b.rank)
        .map(({ item }) => item);
}
export function useOrderWhileOpen(items, key, open) {
    const [order, setOrder] = useState(null);
    if (!open) {
        if (order !== null)
            setOrder(null);
        return [...items];
    }
    const sorted = keepOrder(items, order, key);
    const known = new Set(order);
    const arrived = sorted.map(key).filter((value) => !known.has(value));
    if (arrived.length)
        setOrder([...(order ?? []), ...arrived]);
    return sorted;
}
//# sourceMappingURL=order-while-open.js.map
"use client";
import { useEffect } from "react";
import { installScrollbars } from "../scrollbars.js";
export function Scrollbars() {
    useEffect(installScrollbars, []);
    return null;
}
//# sourceMappingURL=scrollbars.js.map
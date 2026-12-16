import { writeFileSync } from "node:fs";
import { installScrollbars } from "../dist/scrollbars.js";

// Serialize before app bundlers rename or extract parts of the function.
const source = `;(${installScrollbars.toString()})();`;
if (/<\/script/i.test(source)) throw new Error("Unexpected script end tag");
writeFileSync("dist/scrollbar-frame.js", `export const scrollbarFrame = ${JSON.stringify(source)};\n`);
writeFileSync("dist/scrollbar-frame.d.ts", "export declare const scrollbarFrame: string;\n");

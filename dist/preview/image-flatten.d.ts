import { type Mark } from "./image-markup.js";
import type { Size } from "./image-stage.js";
export type FlattenInput = {
    /** The picture as the stage shows it: its URL, and the loaded `<img>` as a fallback. */
    src: string;
    image: HTMLImageElement | null;
    /** The original's name, for the copy's name and type. */
    name: string;
    marks: ReadonlyArray<Mark>;
    /** The size the marks were drawn at: the picture's natural size. */
    size: Size;
    /** The label font's family, the stage's own. */
    font: string;
};
export type Flattened = {
    blob: Blob;
    name: string;
    type: string;
    width: number;
    height: number;
};
/** The font a label is measured and drawn in. */
export declare function labelFont(size: number, family: string): string;
type Surface = {
    canvas: OffscreenCanvas | HTMLCanvasElement;
    context: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
};
export declare function createSurface(width: number, height: number, colorSpace: PredefinedColorSpace): Surface | null;
/** Paints `marks` over the picture and writes the copy. Throws when the browser can't read, draw or write it. */
export declare function flattenMarkup({ src, image, name, marks, size, font }: FlattenInput): Promise<Flattened>;
export {};
//# sourceMappingURL=image-flatten.d.ts.map
/**
 * Flattening a marked-up picture (0.43): the marks are painted over the
 * original pixels, at the picture's full size, and written as a new file.
 * The original is read and never changed.
 *
 * The picture is decoded turned the way its EXIF says, as the stage shows
 * it, and drawn on a canvas in its own colour space, so a Display P3 photo
 * keeps its colours. A browser that can't write the type asked for (WebP in
 * an older Safari) gets a PNG instead.
 */
import { readColorSpace } from "./image-color-space.js";
import { MARKUP_LABEL_OUTLINE, MARKUP_LABEL_WEIGHT, markedName, markupType, type Mark } from "./image-markup.js";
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
export type Flattened = { blob: Blob; name: string; type: string; width: number; height: number };

/** The font a label is measured and drawn in. */
export function labelFont(size: number, family: string): string {
  return `${MARKUP_LABEL_WEIGHT} ${size}px ${family || "system-ui, sans-serif"}`;
}

type Surface = { canvas: OffscreenCanvas | HTMLCanvasElement; context: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D };

export function createSurface(width: number, height: number, colorSpace: PredefinedColorSpace): Surface | null {
  if (typeof OffscreenCanvas === "function") {
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d", { colorSpace });
    return context ? { canvas, context } : null;
  }
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { colorSpace });
  return context ? { canvas, context } : null;
}

async function encode(canvas: Surface["canvas"], type: string): Promise<Blob | null> {
  if ("convertToBlob" in canvas) return canvas.convertToBlob({ type, quality: 0.92 }).catch(() => null);
  return new Promise((resolve) => (canvas as HTMLCanvasElement).toBlob(resolve, type, 0.92));
}

async function readSource(src: string): Promise<Blob | null> {
  try {
    const response = await fetch(src);
    return response.ok ? await response.blob() : null;
  } catch {
    return null;
  }
}

/** Paints `marks` over the picture and writes the copy. Throws when the browser can't read, draw or write it. */
export async function flattenMarkup({ src, image, name, marks, size, font }: FlattenInput): Promise<Flattened> {
  const source = await readSource(src);
  const type = markupType(source?.type ?? "", name);
  const colorSpace = source ? await readColorSpace(source) : "srgb";
  const bitmap = source ? await createImageBitmap(source, { imageOrientation: "from-image" }).catch(() => null) : null;
  try {
    const drawable: CanvasImageSource | null = bitmap ?? (image?.complete && image.naturalWidth ? image : null);
    if (!drawable) throw new Error("The picture couldn't be read");
    const width = bitmap?.width ?? image!.naturalWidth;
    const height = bitmap?.height ?? image!.naturalHeight;
    const surface = createSurface(width, height, colorSpace);
    if (!surface) throw new Error("The browser couldn't draw the copy");
    const { context } = surface;
    // A JPEG has no transparency, and a clear pixel would come out black.
    if (type === "image/jpeg") {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, width, height);
    }
    context.drawImage(drawable, 0, 0, width, height);
    paintMarks(context, marks, width / Math.max(1, size.width), height / Math.max(1, size.height), font);
    let blob = await encode(surface.canvas, type);
    if (!blob || blob.type !== type) blob = await encode(surface.canvas, "image/png");
    if (!blob) throw new Error("The browser couldn't write the copy");
    return { blob, name: markedName(name, blob.type), type: blob.type, width, height };
  } finally {
    bitmap?.close();
  }
}

/** Draws the marks, which are in the picture's natural pixels, scaled to the canvas. */
function paintMarks(
  context: OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D,
  marks: ReadonlyArray<Mark>,
  sx: number,
  sy: number,
  font: string,
): void {
  context.save();
  context.scale(sx, sy);
  context.lineCap = "round";
  context.lineJoin = "round";
  for (const mark of marks) {
    if (mark.kind === "text") {
      context.font = labelFont(mark.size, font);
      context.direction = mark.dir;
      // Drawn from the left end of the baseline in either direction, as
      // the SVG on the stage draws it, so the copy matches what was seen.
      context.textAlign = "left";
      context.lineWidth = mark.size / 7;
      context.strokeStyle = MARKUP_LABEL_OUTLINE;
      context.fillStyle = mark.color;
      context.strokeText(mark.text, mark.x, mark.y);
      context.fillText(mark.text, mark.x, mark.y);
    } else {
      context.strokeStyle = mark.color;
      context.lineWidth = mark.width;
      context.stroke(new Path2D(mark.path));
    }
  }
  context.restore();
}

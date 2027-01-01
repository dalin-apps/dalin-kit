/**
 * Which colour space a picture was made in (0.43), so the marked copy is
 * drawn and written in the same one. A phone's photo is often Display P3,
 * and a copy drawn on an sRGB canvas would lose the colours outside sRGB.
 *
 * A picture is Display P3 when its ICC profile's red, green and blue
 * primaries are P3's, or when a PNG's cICP chunk names P3. Everything else
 * is drawn in sRGB, which is what a browser assumes for a picture with no
 * profile.
 */
/** Whether an ICC profile's three primaries are Display P3's, each to within 0.005. */
export declare function iccIsDisplayP3(profile: Uint8Array): boolean;
/** A JPEG's profile, put back together from its APP2 chunks in their numbered order. */
export declare function jpegProfile(bytes: Uint8Array): Uint8Array | null;
/** The colour space to draw and write `file` in: "display-p3" or "srgb". */
export declare function readColorSpace(file: Blob): Promise<PredefinedColorSpace>;
//# sourceMappingURL=image-color-space.d.ts.map
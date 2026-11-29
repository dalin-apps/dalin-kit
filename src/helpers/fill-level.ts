/**
 * How full a place is, as the family says it.
 *
 * The owner picked one rule for all four apps on 2026-11-27: a meter warns
 * in amber from 80% and turns red from 95%, with the words "Nearly full" and
 * "Full". It was drive's rule. Notes, mail and calendar had gone straight to
 * red at 90% with no word, so a warning arrived with the failure.
 *
 * A share is a fraction, 0 to 1. Anything that isn't a number reads as no
 * warning: a place with no ceiling has nothing to be full of.
 */
export type FillLevel = "ok" | "high" | "full";

/** Where amber starts, and where red does. */
export const FILL_HIGH = 0.8;
export const FILL_FULL = 0.95;

/**
 * Where amber starts for one place. The owner asked on 2026-11-29 for a
 * per-place point in drive, since a disk that must keep room spare wants
 * its warning sooner than one that may run to the brim. Red stays at
 * `FILL_FULL` for everyone. Anything that isn't a fraction above 0 and
 * below `FILL_FULL` reads as the family's 80%.
 */
export function warnPoint(warnAt?: number | null): number {
  return typeof warnAt === "number" && Number.isFinite(warnAt) && warnAt > 0 && warnAt < FILL_FULL ? warnAt : FILL_HIGH;
}

/** How one place is doing. It takes the point as an option, never a bare
 *  second number, so `shares.map(fillLevel)` can't read an index as one. */
export type FillOptions = { warnAt?: number | null };

export function fillLevel(share: number | null | undefined, options?: FillOptions): FillLevel {
  if (typeof share !== "number" || !Number.isFinite(share)) return "ok";
  if (share >= FILL_FULL) return "full";
  const warnAt = typeof options === "object" && options !== null ? options.warnAt : undefined;
  if (share >= warnPoint(warnAt)) return "high";
  return "ok";
}

/** The word a level is given beside its meter, or nothing while all is well. */
export function fillWord(level: FillLevel): "" | "Nearly full" | "Full" {
  if (level === "full") return "Full";
  if (level === "high") return "Nearly full";
  return "";
}

/**
 * A share as a whole percent, 0 to 100. A place that holds something never
 * reads 0, and one that is not yet full never reads 100.
 */
export function fillPercent(share: number | null | undefined): number {
  if (typeof share !== "number" || !Number.isFinite(share) || share <= 0) return 0;
  if (share >= 1) return 100;
  return Math.min(99, Math.max(1, Math.round(share * 100)));
}

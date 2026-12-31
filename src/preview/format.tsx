import { MiddleTruncate, splitExtension, splitMiddle } from "../components/middle-truncate.js";
export function MidName({ name, file }: { name: string; file: boolean }) {
  return (
    <MiddleTruncate className="nm" split={file ? splitExtension : splitMiddle}>
      {name}
    </MiddleTruncate>
  );
}
export function formatDateTime(ms: number) {
  return new Date(ms).toLocaleString();
}
export function formatBytes(n: number | null): string {
  if (n == null || !Number.isFinite(n)) return "";
  if (n < 1000) return `${n} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = n;
  let i = -1;
  do {
    v /= 1000;
    i++;
  } while (v >= 1000 && i < units.length - 1);
  return `${v >= 100 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
}

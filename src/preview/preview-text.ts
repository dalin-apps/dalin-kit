import { FIRST_BYTES, TEXT_BYTES } from "./preview-data.js";

type StreamCursor = {
  decoder: TextDecoder;
  body: string;
  size: number;
  announced: number;
  update: (body: string, cut: boolean, loading: boolean) => void;
};

async function consumeStream(res: Response, allowance: number, cur: StreamCursor): Promise<boolean> {
  if (!res.ok) throw new Error("Text did not load");
  if (!res.body) {
    const text = await res.text();
    const slice = text.slice(0, TEXT_BYTES);
    cur.body += slice;
    cur.size += slice.length;
    return text.length > slice.length;
  }
  const reader = res.body.getReader();
  let read = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return false;
      const take = value.subarray(0, Math.min(allowance - read, TEXT_BYTES - cur.size));
      cur.body += cur.decoder.decode(take, { stream: true });
      cur.size += take.length;
      read += take.length;
      if (cur.size >= FIRST_BYTES && (cur.announced === 0 || cur.size - cur.announced >= 512 * 1024)) {
        cur.announced = cur.size;
        cur.update(cur.body, false, true);
      }
      if (read >= allowance || cur.size >= TEXT_BYTES) return true;
    }
  } finally {
    await reader.cancel();
  }
}

function parseContentTotal(res: Response, ranged: boolean): number {
  const raw = ranged
    ? Number(res.headers.get("content-range")?.split("/")[1])
    : Number(res.headers.get("content-length"));
  return Number.isFinite(raw) && raw > 0 ? raw : 0;
}

async function fetchContinuation(url: string, signal: AbortSignal, cur: StreamCursor): Promise<void> {
  const next = await fetch(url, { signal, headers: { Range: `bytes=${cur.size}-${TEXT_BYTES - 1}` } });
  if (next.status === 206 && next.headers.get("content-range")?.startsWith(`bytes ${cur.size}-`)) {
    await consumeStream(next, TEXT_BYTES - cur.size, cur);
    return;
  }
  if (next.status === 200) {
    cur.body = "";
    cur.size = 0;
    await consumeStream(next, TEXT_BYTES, cur);
    return;
  }
  if (next.status !== 416) throw new Error("Invalid text range");
}

// Range-first reads keep a log's first screen independent of its length.
export async function streamText(
  url: string,
  signal: AbortSignal,
  update: (body: string, cut: boolean, loading: boolean) => void,
): Promise<void> {
  let first = await fetch(url, { signal, headers: { Range: `bytes=0-${FIRST_BYTES - 1}` } });
  if (first.status === 416) {
    if (/\/0$/.test(first.headers.get("content-range") ?? "")) {
      update("", false, false);
      return;
    }
    first = await fetch(url, { signal });
  }
  const ranged = first.status === 206;
  if (ranged && !/^bytes 0-\d+\//.test(first.headers.get("content-range") ?? "")) {
    throw new Error("Invalid text range");
  }
  const cur: StreamCursor = { decoder: new TextDecoder(), body: "", size: 0, announced: 0, update };
  const total = parseContentTotal(first, ranged);
  const capped = await consumeStream(first, ranged ? FIRST_BYTES : TEXT_BYTES, cur);
  update(cur.body, false, true);
  if (ranged && capped && (!total || cur.size < total)) {
    await fetchContinuation(url, signal, cur);
  }
  cur.body += cur.decoder.decode();
  update(cur.body, total ? cur.size < total : cur.size >= TEXT_BYTES, false);
}

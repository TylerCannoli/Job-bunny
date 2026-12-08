/**
 * Application-link verification. Deterministic — no model call needed.
 * A link is "verified" if the server answers 2xx/3xx to HEAD (falling back to a
 * ranged GET for servers that reject HEAD) and the final page doesn't look like a
 * "this job is no longer available" notice.
 */
export interface VerifyResult {
  status: "verified" | "dead" | "unverified";
  http: number | null;
  finalUrl: string | null;
  reason?: string;
}

const CLOSED_PATTERNS = [
  /job (is )?no longer (available|accepting)/i,
  /this (position|posting|job) has (been )?(filled|closed|expired)/i,
  /posting (has )?expired/i,
  /page not found/i,
  /we couldn.t find that job/i,
];

export async function verifyLink(url: string, timeoutMs = 12_000): Promise<VerifyResult> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  const headers = { "User-Agent": "Mozilla/5.0 (compatible; JobBunny/0.1 link-check)", Accept: "text/html,*/*" };
  try {
    let res: Response;
    try {
      res = await fetch(url, { method: "HEAD", redirect: "follow", signal: ctl.signal, headers });
      if (res.status === 405 || res.status === 403 || res.status === 400) throw new Error("retry-get");
    } catch {
      res = await fetch(url, { method: "GET", redirect: "follow", signal: ctl.signal, headers: { ...headers, Range: "bytes=0-65535" } });
    }
    if (res.status >= 400) return { status: res.status === 404 || res.status === 410 ? "dead" : "unverified", http: res.status, finalUrl: res.url };
    if (res.body && (res.headers.get("content-type") ?? "").includes("text/html")) {
      const text = (await res.text()).slice(0, 65_536);
      if (CLOSED_PATTERNS.some((p) => p.test(text))) return { status: "dead", http: res.status, finalUrl: res.url, reason: "closed notice" };
    }
    return { status: "verified", http: res.status, finalUrl: res.url };
  } catch (e) {
    return { status: "unverified", http: null, finalUrl: null, reason: e instanceof Error ? e.message : String(e) };
  } finally {
    clearTimeout(t);
  }
}

/** Verify many links with bounded concurrency. */
export async function verifyAll<T extends { apply_url: string }>(items: T[], concurrency = 4): Promise<Map<T, VerifyResult>> {
  const out = new Map<T, VerifyResult>();
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      while (i < items.length) {
        const item = items[i++];
        out.set(item, await verifyLink(item.apply_url));
      }
    }),
  );
  return out;
}

import { access } from "node:fs/promises";
import path from "node:path";

const reachabilityCache = new Map<string, boolean>();

export function isLookasideUrl(url: string): boolean {
  return (
    url.includes("lookaside.instagram.com") ||
    url.includes("lookaside.fbsbx.com")
  );
}

export async function isImageReachable(url: string): Promise<boolean> {
  const cached = reachabilityCache.get(url);
  if (cached !== undefined) return cached;

  let ok = false;

  if (url.startsWith("/")) {
    try {
      await access(path.join(process.cwd(), "public", url.replace(/^\/+/, "")));
      ok = true;
    } catch {
      ok = false;
    }
  } else {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      let res = await fetch(url, {
        method: "GET",
        headers: { Range: "bytes=0-0" },
        signal: controller.signal,
        cache: "no-store",
      });

      if (res.status === 405 || res.status === 501 || res.status === 416) {
        res = await fetch(url, {
          method: "GET",
          signal: controller.signal,
          cache: "no-store",
        });
      }

      if (res.ok) {
        const contentType = (res.headers.get("content-type") || "").toLowerCase();
        ok =
          !contentType ||
          contentType.startsWith("image/") ||
          contentType.includes("octet-stream");
      }
    } catch {
      ok = false;
    } finally {
      clearTimeout(timer);
    }
  }

  reachabilityCache.set(url, ok);
  return ok;
}

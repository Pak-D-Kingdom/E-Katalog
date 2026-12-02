import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isImageReachable, isLookasideUrl } from "@/lib/image-url";
import { z } from "zod";

export const dynamic = "force-dynamic";

const MAX_ITEMS = 500;
const CONCURRENCY = 8;

const bodySchema = z.object({
  items: z
    .array(
      z.object({
        kode_produk: z.string().trim().min(1).max(120),
        foto_url: z.string().trim().min(1).max(2048),
      })
    )
    .min(1)
    .max(MAX_ITEMS),
});

function getLegacySkuParts(kodeProduk: string) {
  const code = kodeProduk.trim().toUpperCase();
  const twoWordMatch = code.match(/^(.+)-([A-Z0-9]{1,4})-([A-Z0-9]{1,4})-(\d+)$/);
  const oneWordMatch = twoWordMatch ? null : code.match(/^(.+)-([A-Z0-9]{1,4})-(\d+)$/);
  const prefix = twoWordMatch ? twoWordMatch[1] : oneWordMatch?.[1];
  const nameKey = twoWordMatch
    ? `${twoWordMatch[2]}-${twoWordMatch[3]}`
    : oneWordMatch?.[2];
  const sequenceText = twoWordMatch ? twoWordMatch[4] : oneWordMatch?.[3];
  if (!prefix || !nameKey || !sequenceText) return null;

  const sequence = Number(sequenceText);
  if (!Number.isSafeInteger(sequence) || sequence < 1) return null;

  return { prefix, nameKey, sequence };
}

function getProductSkuNameKey(namaProduk: string) {
  const words = namaProduk
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (words.length === 0) return null;
  return words.slice(0, 2).map((word) => word.slice(0, 4)).join("-");
}

function getStoredSkuPrefix(kodeProduk: string) {
  return kodeProduk.trim().toUpperCase().match(/^(.+)-\d+$/)?.[1] ?? null;
}

function isValidHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  async function run() {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      results[index] = await worker(items[index]);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => run())
  );
  return results;
}

export async function POST(request: Request) {
  try {
    await requireAdmin();

    const raw = await request.json().catch(() => ({}));
    if (Array.isArray(raw?.items) && raw.items.length > MAX_ITEMS) {
      return NextResponse.json(
        { error: `Maksimal ${MAX_ITEMS} URL per import. Pecah file menjadi beberapa bagian.` },
        { status: 400 }
      );
    }

    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Input tidak valid." }, { status: 400 });
    }

    const items = parsed.data.items;
    let skipped = 0;
    let notFound = 0;
    let invalid = 0;
    let unreachable = 0;
    let matchedByLegacySku = 0;
    const errors: string[] = [];
    const pushError = (message: string) => {
      if (errors.length < 50) errors.push(message);
    };

    // Legacy SKU suffixes follow the original product import order.
    const products = await prisma.produk.findMany({
      select: { id: true, kode_produk: true, nama_produk: true, foto_url: true },
      orderBy: { id: "asc" },
    });
    const productsByCode = new Map(
      products.map((product) => [product.kode_produk.trim().toUpperCase(), product])
    );
    const productsByLegacySku = new Map<string, typeof products>();
    for (const product of products) {
      const prefix = getStoredSkuPrefix(product.kode_produk);
      const nameKey = getProductSkuNameKey(product.nama_produk);
      if (!prefix || !nameKey) continue;
      const key = `${prefix}\0${nameKey}`;
      const matches = productsByLegacySku.get(key) ?? [];
      matches.push(product);
      productsByLegacySku.set(key, matches);
    }

    const toCheck: { id: number; url: string }[] = [];

    for (const item of items) {
      const url = item.foto_url.trim();
      let product = productsByCode.get(item.kode_produk.trim().toUpperCase());
      if (!product) {
        const legacySku = getLegacySkuParts(item.kode_produk);
        if (legacySku) {
          const key = `${legacySku.prefix}\0${legacySku.nameKey}`;
          product = productsByLegacySku.get(key)?.[legacySku.sequence - 1];
          if (product) matchedByLegacySku += 1;
        }
      }

      if (!product) {
        notFound += 1;
        pushError(`${item.kode_produk}: produk tidak ditemukan.`);
        continue;
      }

      if (product.foto_url === url) {
        skipped += 1;
        continue;
      }

      if (!isValidHttpUrl(url)) {
        invalid += 1;
        pushError(`${product.kode_produk}: URL tidak valid (harus http/https).`);
        continue;
      }

      if (isLookasideUrl(url)) {
        unreachable += 1;
        pushError(`${product.kode_produk}: URL lookaside Instagram/Facebook tidak dipakai.`);
        continue;
      }

      toCheck.push({ id: product.id, url });
    }

    const checked = await mapWithConcurrency(toCheck, CONCURRENCY, async (item) => ({
      ...item,
      ok: await isImageReachable(item.url),
    }));

    const valid: { id: number; url: string }[] = [];
    for (const item of checked) {
      if (item.ok) {
        valid.push({ id: item.id, url: item.url });
      } else {
        unreachable += 1;
        pushError(`Produk id ${item.id}: gambar tidak bisa dibuka / bukan gambar.`);
      }
    }

    if (valid.length > 0) {
      await prisma.$transaction(
        valid.map((item) =>
          prisma.produk.update({
            where: { id: item.id },
            data: { foto_url: item.url },
          })
        )
      );
    }

    return NextResponse.json({
      total: items.length,
      updated: valid.length,
      skipped,
      notFound,
      invalid,
      unreachable,
      matchedByLegacySku,
      errors,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Tidak berizin." }, { status: 401 });
    }
    console.error("Import foto URL error:", error);
    return NextResponse.json({ error: "Gagal mengimpor foto URL." }, { status: 500 });
  }
}

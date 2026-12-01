import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

function normalizeText(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function priceKey(p: {
  jenis_harga: string;
  harga: unknown;
  harga_min: unknown;
  harga_max: unknown;
  satuan: string;
}): string {
  return `${p.jenis_harga}|${p.harga ?? ""}|${p.harga_min ?? ""}|${p.harga_max ?? ""}|${p.satuan}`;
}

export async function GET() {
  try {
    await requireAdmin();

    const products = await prisma.produk.findMany({
      select: {
        id: true,
        kode_produk: true,
        nama_produk: true,
        kategori_id: true,
        kategori: { select: { nama_kategori: true } },
        jenis_harga: true,
        harga: true,
        harga_min: true,
        harga_max: true,
        satuan: true,
        foto_url: true,
      },
      orderBy: { id: "asc" },
    });

    type Product = (typeof products)[number];

    // Group by normalized name.
    const byName = new Map<string, Product[]>();
    for (const p of products) {
      const key = normalizeText(p.nama_produk);
      const list = byName.get(key) ?? [];
      list.push(p);
      byName.set(key, list);
    }

    const auto: { key: string; keep: Product; duplicates: Product[] }[] = [];
    const confirm: { key: string; products: Product[] }[] = [];

    for (const [name, list] of byName) {
      if (list.length < 2) continue;
      // Check if all have the same price key.
      const keys = new Set(list.map(priceKey));
      if (keys.size === 1) {
        auto.push({ key: name, keep: list[0], duplicates: list.slice(1) });
      } else {
        confirm.push({ key: name, products: list });
      }
    }

    return NextResponse.json({
      auto: auto.map((g) => ({
        nama: g.key,
        keep: g.keep,
        duplicates: g.duplicates,
      })),
      confirm: confirm.map((g) => ({
        nama: g.key,
        products: g.products,
      })),
      totalAuto: auto.reduce((s, g) => s + g.duplicates.length, 0),
      totalConfirm: confirm.length,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Tidak berizin." }, { status: 401 });
    }
    console.error("Dedupe GET error:", error);
    return NextResponse.json({ error: "Gagal memuat duplikat." }, { status: 500 });
  }
}

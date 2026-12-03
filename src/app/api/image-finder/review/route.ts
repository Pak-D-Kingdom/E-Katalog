import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isImageReachable, isLookasideUrl } from "@/lib/image-url";
import { z } from "zod";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 10;
const MAX_ITEMS = 50;

const bodySchema = z.object({
  items: z
    .array(
      z.object({
        produkId: z.number().int().positive(),
        fotoUrl: z.string().trim().max(2048).optional(),
      })
    )
    .min(1)
    .max(MAX_ITEMS),
});

function isValidHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

const reviewableWhere = {
  foto_url: { not: null },
  NOT: { foto_url: "" },
};

export async function GET(request: Request) {
  try {
    await requireAdmin();

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
    const pageSize = Math.min(50, Math.max(1, Number(searchParams.get("pageSize") ?? String(PAGE_SIZE)) || PAGE_SIZE));
    const status = searchParams.get("status") === "checked" ? "checked" : "unchecked";
    const kategoriId = Number(searchParams.get("kategoriId") ?? "");
    const subkategoriId = Number(searchParams.get("subkategoriId") ?? "");

    const scope = {
      ...reviewableWhere,
      ...(Number.isInteger(kategoriId) && kategoriId > 0 ? { kategori_id: kategoriId } : {}),
      ...(Number.isInteger(subkategoriId) && subkategoriId > 0
        ? { subkategori_id: subkategoriId }
        : {}),
    };

    const [items, reviewable, belum] = await Promise.all([
      prisma.produk.findMany({
        where:
          status === "checked"
            ? { ...scope, foto_dicek_pada: { not: null } }
            : { ...scope, foto_dicek_pada: null },
        select: {
          id: true,
          kode_produk: true,
          nama_produk: true,
          foto_url: true,
          foto_dicek_pada: true,
          kategori: { select: { nama_kategori: true } },
          kandidat_gambar: {
            select: {
              id: true,
              image_url: true,
              thumbnail_url: true,
              judul: true,
            },
            orderBy: { relevansi: "desc" },
            take: 5,
          },
        },
        orderBy:
          status === "checked"
            ? [{ foto_dicek_pada: "desc" as const }, { id: "desc" as const }]
            : [{ id: "asc" as const }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.produk.count({ where: scope }),
      prisma.produk.count({
        where: { ...scope, foto_dicek_pada: null },
      }),
    ]);

    return NextResponse.json({
      items,
      counts: { total: reviewable, belum, sudah: reviewable - belum },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Tidak berizin." }, { status: 401 });
    }
    console.error("Image review GET error:", error);
    const code = (error as { code?: string })?.code;
    return NextResponse.json(
      { error: code ? `Gagal memuat antrean produk (${code}).` : "Gagal memuat antrean produk." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    await requireAdmin();

    const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: "Input tidak valid." }, { status: 400 });
    }

    const items = parsed.data.items;

    // Validasi semua URL dulu; satu gagal = tidak ada yang ditulis.
    const checked = await Promise.all(
      items.map(async (item) => {
        const url = item.fotoUrl?.trim();
        if (!url) return { produkId: item.produkId, ok: true, url: undefined };

        if (!isValidHttpUrl(url)) {
          return { produkId: item.produkId, ok: false, url: undefined, reason: "URL harus http/https." };
        }
        if (isLookasideUrl(url)) {
          return { produkId: item.produkId, ok: false, url: undefined, reason: "URL lookaside Instagram/Facebook tidak dipakai." };
        }
        if (!(await isImageReachable(url))) {
          return { produkId: item.produkId, ok: false, url: undefined, reason: "Gambar tidak bisa dibuka / bukan gambar." };
        }
        return { produkId: item.produkId, ok: true, url };
      })
    );

    const problems = checked
      .filter((item) => !item.ok)
      .map((item) => ({ produkId: item.produkId, reason: item.reason }));

    if (problems.length > 0) {
      return NextResponse.json(
        { error: "Beberapa URL gambar tidak valid.", problems },
        { status: 400 }
      );
    }

    const now = new Date();
    await prisma.$transaction(
      checked.map((item) =>
        prisma.produk.update({
          where: { id: item.produkId },
          data: {
            ...(item.url ? { foto_url: item.url } : {}),
            foto_dicek_pada: now,
          },
        })
      )
    );

    return NextResponse.json({ checked: checked.length });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Tidak berizin." }, { status: 401 });
    }
    if ((error as { code?: string })?.code === "P2025") {
      return NextResponse.json({ error: "Produk tidak ditemukan." }, { status: 404 });
    }
    console.error("Image review POST error:", error);
    return NextResponse.json({ error: "Gagal menyimpan hasil pengecekan." }, { status: 500 });
  }
}

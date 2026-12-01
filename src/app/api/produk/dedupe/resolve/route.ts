import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  groups: z
    .array(
      z.object({
        keep_id: z.number().int().positive(),
        delete_ids: z.array(z.number().int().positive()).min(1),
      })
    )
    .min(1)
    .optional(),
  auto: z.boolean().optional(),
});

export async function POST(request: Request) {
  try {
    await requireAdmin();

    const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: "Input tidak valid." }, { status: 400 });
    }

    const { groups, auto } = parsed.data;

    // Build list of (keep, delete[]) groups.
    const toResolve: { keep_id: number; delete_ids: number[] }[] = [];

    if (auto) {
      // Fetch all auto-duplicate groups.
      const products = await prisma.produk.findMany({
        select: {
          id: true,
          nama_produk: true,
          jenis_harga: true,
          harga: true,
          harga_min: true,
          harga_max: true,
          satuan: true,
        },
        orderBy: { id: "asc" },
      });

      function normalizeText(v: unknown) {
        return String(v ?? "")
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, " ")
          .trim();
      }
      function priceKey(p: (typeof products)[0]) {
        return `${p.jenis_harga}|${p.harga ?? ""}|${p.harga_min ?? ""}|${p.harga_max ?? ""}|${p.satuan}`;
      }

      const byName = new Map<string, typeof products>();
      for (const p of products) {
        const key = normalizeText(p.nama_produk);
        const list = byName.get(key) ?? [];
        list.push(p);
        byName.set(key, list);
      }

      for (const [, list] of byName) {
        if (list.length < 2) continue;
        const keys = new Set(list.map(priceKey));
        if (keys.size !== 1) continue; // only auto groups
        toResolve.push({
          keep_id: list[0].id,
          delete_ids: list.slice(1).map((p) => p.id),
        });
      }
    }

    if (groups) {
      toResolve.push(...groups);
    }

    if (toResolve.length === 0) {
      return NextResponse.json({ error: "Tidak ada duplikat untuk diproses." }, { status: 400 });
    }

    let merged = 0;
    let deleted = 0;

    await prisma.$transaction(async (tx) => {
      for (const g of toResolve) {
        const keep = await tx.produk.findUnique({ where: { id: g.keep_id } });
        if (!keep) continue;

        for (const dupId of g.delete_ids) {
          if (dupId === g.keep_id) continue;
          const dup = await tx.produk.findUnique({ where: { id: dupId } });
          if (!dup) continue;

          // Reassign foreign keys.
          await tx.detail_pesanan.updateMany({
            where: { produk_id: dupId },
            data: { produk_id: g.keep_id },
          });
          await tx.riwayat_perubahan_harga.updateMany({
            where: { produk_id: dupId },
            data: { produk_id: g.keep_id },
          });
          await tx.kandidat_gambar_produk.updateMany({
            where: { produk_id: dupId },
            data: { produk_id: g.keep_id },
          });
          // pencarian_gambar_produk is 1:1 unique; delete duplicate's if keep already has one.
          const keepSearch = await tx.pencarian_gambar_produk.findUnique({
            where: { produk_id: g.keep_id },
          });
          if (keepSearch) {
            await tx.pencarian_gambar_produk.deleteMany({
              where: { produk_id: dupId },
            });
          } else {
            await tx.pencarian_gambar_produk.updateMany({
              where: { produk_id: dupId },
              data: { produk_id: g.keep_id },
            });
          }

          // Copy foto_url if keep has none.
          if (!keep.foto_url && dup.foto_url) {
            await tx.produk.update({
              where: { id: g.keep_id },
              data: { foto_url: dup.foto_url },
            });
          }

          await tx.produk.delete({ where: { id: dupId } });
          deleted += 1;
        }
        merged += 1;
      }
    });

    return NextResponse.json({ merged, deleted });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Tidak berizin." }, { status: 401 });
    }
    const code = (error as { code?: string })?.code;
    if (code === "P2002") {
      return NextResponse.json(
        { error: "Kode produk atau slug bentrok saat merge." },
        { status: 409 }
      );
    }
    console.error("Dedupe resolve error:", error);
    return NextResponse.json({ error: "Gagal menggabungkan produk." }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

function asRecord(value: Prisma.JsonValue): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function decimalValue(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  return String(value);
}

export async function POST(request: Request) {
  try {
    await requireAdmin();
    if (
      typeof prisma.bulk_update_batch?.updateMany !== "function" ||
      typeof prisma.bulk_update_snapshot_item?.findMany !== "function"
    ) {
      return NextResponse.json(
        {
          error:
            "Prisma Client belum memuat model snapshot. Jalankan prisma generate lalu mulai ulang server.",
        },
        { status: 503 }
      );
    }
    const body = (await request.json()) as { batchId?: string };
    if (!body.batchId || !/^[0-9a-f-]{36}$/i.test(body.batchId)) {
      return NextResponse.json({ error: "Restore point tidak valid." }, { status: 400 });
    }

    const claimed = await prisma.bulk_update_batch.updateMany({
      where: {
        id: body.batchId,
        status: { in: ["ready", "partial"] },
      },
      data: { status: "rollback_in_progress" },
    });
    if (claimed.count !== 1) {
      return NextResponse.json(
        { error: "Restore point tidak tersedia atau sudah dipulihkan." },
        { status: 409 }
      );
    }

    const items = await prisma.bulk_update_snapshot_item.findMany({
      where: { batch_id: body.batchId, rolled_back_at: null },
      orderBy: { id: "asc" },
    });
    let restored = 0;
    let skipped = 0;
    const details: Array<{ productId: number; reason: string }> = [];

    for (const item of items) {
      try {
        const wasRestored = await prisma.$transaction(async (transaction) => {
          const current = await transaction.produk.findUnique({
            where: { id: item.product_id },
            include: {
              kategori: { select: { nama_kategori: true } },
              subkategori: { select: { nama_subkategori: true } },
            },
          });
          if (!current || current.diperbarui_pada.getTime() !== item.after_version.getTime()) {
            return false;
          }

          const before = asRecord(item.before_data);
          const updateData: Prisma.produkUncheckedUpdateInput = {
            kategori_id:
              typeof before.kategori_id === "number" ? before.kategori_id : null,
            subkategori_id:
              typeof before.subkategori_id === "number"
                ? before.subkategori_id
                : null,
            kode_produk: String(before.kode_produk ?? current.kode_produk),
            nama_produk: String(before.nama_produk ?? current.nama_produk),
            slug: String(before.slug ?? current.slug),
            deskripsi: String(before.deskripsi ?? ""),
            informasi_gizi: before.informasi_gizi as Prisma.InputJsonValue,
            jenis_harga: String(before.jenis_harga ?? "tetap"),
            harga: decimalValue(before.harga),
            harga_min: decimalValue(before.harga_min),
            harga_max: decimalValue(before.harga_max),
            stok:
              typeof before.stok === "number" ? before.stok : null,
            satuan: String(before.satuan ?? "unit"),
            foto_url:
              typeof before.foto_url === "string" ? before.foto_url : null,
            tersedia: Boolean(before.tersedia),
          };
          const updated = await transaction.produk.update({
            where: { id: current.id },
            data: updateData,
            include: {
              kategori: { select: { nama_kategori: true } },
              subkategori: { select: { nama_subkategori: true } },
            },
          });

          const priceChanged =
            current.jenis_harga !== updated.jenis_harga ||
            current.harga?.toString() !== updated.harga?.toString() ||
            current.harga_min?.toString() !== updated.harga_min?.toString() ||
            current.harga_max?.toString() !== updated.harga_max?.toString();
          const categoryChanged = current.kategori_id !== updated.kategori_id;
          const subcategoryChanged =
            current.subkategori_id !== updated.subkategori_id;
          const unitChanged = current.satuan !== updated.satuan;
          const descriptionChanged = current.deskripsi !== updated.deskripsi;
          if (priceChanged || categoryChanged || subcategoryChanged || unitChanged || descriptionChanged) {
            await transaction.riwayat_perubahan_harga.create({
              data: {
                produk_id: current.id,
                kode_produk: current.kode_produk,
                nama_produk: current.nama_produk,
                kategori_lama: current.kategori?.nama_kategori ?? null,
                kategori_baru: updated.kategori?.nama_kategori ?? null,
                subkategori_lama: current.subkategori?.nama_subkategori ?? null,
                subkategori_baru: updated.subkategori?.nama_subkategori ?? null,
                kategori_berubah: categoryChanged,
                subkategori_berubah: subcategoryChanged,
                satuan_lama: current.satuan,
                satuan_baru: updated.satuan,
                satuan_berubah: unitChanged,
                deskripsi_lama: current.deskripsi,
                deskripsi_baru: updated.deskripsi,
                deskripsi_berubah: descriptionChanged,
                jenis_harga_berubah:
                  current.jenis_harga !== updated.jenis_harga,
                harga_berubah: priceChanged,
                jenis_harga_lama: current.jenis_harga,
                harga_lama: current.harga,
                harga_min_lama: current.harga_min,
                harga_max_lama: current.harga_max,
                jenis_harga_baru: updated.jenis_harga,
                harga_baru: updated.harga,
                harga_min_baru: updated.harga_min,
                harga_max_baru: updated.harga_max,
              },
            });
          }

          await transaction.bulk_update_snapshot_item.update({
            where: { id: item.id },
            data: { rolled_back_at: new Date() },
          });
          return true;
        });

        if (wasRestored) restored++;
        else {
          skipped++;
          if (details.length < 100) {
            details.push({
              productId: item.product_id,
              reason: "Produk berubah setelah update; tidak ditimpa saat rollback.",
            });
          }
        }
      } catch (error) {
        skipped++;
        console.error(`Rollback produk ${item.product_id} gagal:`, error);
        if (details.length < 100) {
          details.push({
            productId: item.product_id,
            reason:
              error instanceof Error
                ? error.message
                : "Pemulihan produk gagal.",
          });
        }
      }
    }

    const status = skipped === 0 ? "reverted" : "rollback_partial";
    await prisma.bulk_update_batch.update({
      where: { id: body.batchId },
      data: {
        status,
        reverted_at: new Date(),
      },
    });

    return NextResponse.json({
      message:
        skipped === 0
          ? "Pemulihan selesai."
          : "Pemulihan selesai sebagian. Produk yang berubah setelah update tidak ditimpa.",
      status,
      restored,
      skipped,
      details,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Tidak berizin." }, { status: 401 });
    }
    console.error("Rollback bulk update error:", error);
    return NextResponse.json(
      { error: "Restore point tidak dapat dipulihkan." },
      { status: 500 }
    );
  }
}

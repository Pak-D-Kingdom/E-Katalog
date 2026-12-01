
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  hasPriceAmountChanged,
  hasPriceChanged,
} from "@/lib/pricing";
import { prefixForCategory, rewriteSkuPrefix } from "@/lib/sku";
import { produkSchema, zodErrorMessage } from "@/lib/validation";

export const dynamic = "force-dynamic";

type Context = {
  params: Promise<{ id: string }>;
};

function getPrismaCode(error: unknown): string | undefined {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error
  ) {
    return String(error.code);
  }

  return undefined;
}

// PUT: Mengedit produk
export async function PUT(
  request: Request,
  { params }: Context
) {
  try {
    await requireAdmin();

    const id = Number((await params).id);

    if (!Number.isInteger(id) || id < 1) {
      return NextResponse.json(
        { error: "ID produk tidak valid." },
        { status: 400 }
      );
    }

    const parsed = produkSchema.safeParse(
      await request.json()
    );

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: zodErrorMessage(parsed.error),
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const {
      kategori_id,
      subkategori_id,
      ...data
    } = parsed.data;

    // Memastikan kategori utama tersedia
    const kategori = await prisma.kategori.findUnique({
      where: { id: kategori_id },
      select: { id: true, nama_kategori: true },
    });

    if (!kategori) {
      return NextResponse.json(
        { error: "Kategori utama tidak ditemukan." },
        { status: 404 }
      );
    }

    // Memastikan subkategori sesuai dengan kategori utama
    if (subkategori_id != null) {
      const subkategori = await prisma.subkategori.findFirst({
        where: {
          id: subkategori_id,
          kategori_id,
        },
        select: { id: true },
      });

      if (!subkategori) {
        return NextResponse.json(
          {
            error:
              "Subkategori tidak sesuai dengan kategori utama yang dipilih.",
          },
          { status: 400 }
        );
      }
    }

    const produk = await prisma.$transaction(async (transaction) => {
      const existing = await transaction.produk.findUnique({
        where: { id },
        include: {
          kategori: { select: { nama_kategori: true } },
          subkategori: { select: { nama_subkategori: true } },
        },
      });

      if (!existing) return null;

      const priceChanged = hasPriceChanged(existing, data);
      const kategoriBerubah = existing.kategori_id !== kategori_id;
      const subkategoriBerubah =
        existing.subkategori_id !== (subkategori_id ?? null);
      const satuanBerubah = existing.satuan !== data.satuan;
      const deskripsiBerubah = existing.deskripsi !== data.deskripsi;
      const jenisHargaBerubah =
        existing.jenis_harga !== data.jenis_harga;

      // Pindah kategori: prefix SKU ikut kategori baru, kecuali user
      // mengetik SKU baru sendiri.
      let nextKodeProduk = data.kode_produk;
      if (kategoriBerubah && data.kode_produk === existing.kode_produk) {
        const others = await transaction.produk.findMany({
          where: { id: { not: id } },
          select: { kode_produk: true },
        });
        const usedSkus = new Set(
          others.map((item) => item.kode_produk.trim().toLowerCase())
        );
        nextKodeProduk = rewriteSkuPrefix(
          existing.kode_produk,
          prefixForCategory(kategori.nama_kategori),
          usedSkus
        );
      }

      const updated = await transaction.produk.update({
        where: { id },
        data: {
          ...data,
          kode_produk: nextKodeProduk,
          kategori_id,
          subkategori_id: subkategori_id ?? null,
          foto_url: data.foto_url ?? null,
        },
        include: {
          kategori: true,
          subkategori: true,
        },
      });

      if (
        priceChanged ||
        kategoriBerubah ||
        subkategoriBerubah ||
        satuanBerubah ||
        deskripsiBerubah
      ) {
        await transaction.riwayat_perubahan_harga.create({
          data: {
            produk_id: id,
            kode_produk: updated.kode_produk,
            nama_produk: updated.nama_produk,
            kategori_lama: existing.kategori?.nama_kategori ?? null,
            kategori_baru: updated.kategori?.nama_kategori ?? null,
            subkategori_lama:
              existing.subkategori?.nama_subkategori ?? null,
            subkategori_baru:
              updated.subkategori?.nama_subkategori ?? null,
            kategori_berubah: kategoriBerubah,
            subkategori_berubah: subkategoriBerubah,
            satuan_lama: existing.satuan,
            satuan_baru: updated.satuan,
            satuan_berubah: satuanBerubah,
            deskripsi_lama: existing.deskripsi,
            deskripsi_baru: updated.deskripsi,
            deskripsi_berubah: deskripsiBerubah,
            jenis_harga_berubah: jenisHargaBerubah,
            harga_berubah: hasPriceAmountChanged(existing, data),
            jenis_harga_lama: existing.jenis_harga,
            harga_lama: existing.harga,
            harga_min_lama: existing.harga_min,
            harga_max_lama: existing.harga_max,
            jenis_harga_baru: updated.jenis_harga,
            harga_baru: updated.harga,
            harga_min_baru: updated.harga_min,
            harga_max_baru: updated.harga_max,
          },
        });
      }

      return updated;
    });

    if (!produk) {
      return NextResponse.json(
        { error: "Produk tidak ditemukan." },
        { status: 404 }
      );
    }

    return NextResponse.json({ produk });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "UNAUTHORIZED"
    ) {
      return NextResponse.json(
        { error: "Tidak berizin." },
        { status: 401 }
      );
    }

    const code = getPrismaCode(error);

    if (code === "P2002") {
      return NextResponse.json(
        { error: "Kode produk atau slug sudah digunakan." },
        { status: 409 }
      );
    }

    if (code === "P2025") {
      return NextResponse.json(
        { error: "Produk atau data terkait tidak ditemukan." },
        { status: 404 }
      );
    }

    if (code === "P2003") {
      return NextResponse.json(
        { error: "Kategori atau subkategori tidak valid." },
        { status: 400 }
      );
    }

    console.error("Update produk error:", error);

    return NextResponse.json(
      { error: "Gagal memperbarui produk." },
      { status: 500 }
    );
  }
}

// DELETE: Menghapus produk
export async function DELETE(
  _request: Request,
  { params }: Context
) {
  try {
    await requireAdmin();

    const id = Number((await params).id);

    if (!Number.isInteger(id) || id < 1) {
      return NextResponse.json(
        { error: "ID produk tidak valid." },
        { status: 400 }
      );
    }

    await prisma.produk.delete({
      where: { id },
    });

    return NextResponse.json({
      ok: true,
      message:
        "Produk berhasil dihapus. Snapshot produk pada riwayat pesanan tetap tersimpan.",
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "UNAUTHORIZED"
    ) {
      return NextResponse.json(
        { error: "Tidak berizin." },
        { status: 401 }
      );
    }

    const code = getPrismaCode(error);

    if (code === "P2025") {
      return NextResponse.json(
        { error: "Produk tidak ditemukan." },
        { status: 404 }
      );
    }

    if (code === "P2003") {
      return NextResponse.json(
        { error: "Produk masih digunakan oleh data lain." },
        { status: 409 }
      );
    }

    console.error("Delete produk error:", error);

    return NextResponse.json(
      { error: "Gagal menghapus produk." },
      { status: 500 }
    );
  }
}

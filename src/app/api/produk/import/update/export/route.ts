import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await requireAdmin();
    const products = await prisma.produk.findMany({
      orderBy: { kode_produk: "asc" },
      include: {
        kategori: { select: { nama_kategori: true } },
        subkategori: { select: { nama_subkategori: true } },
      },
    });

    if (products.length > 10_000) {
      return NextResponse.json(
        { error: "Ekspor dibatasi maksimal 10.000 SKU per file." },
        { status: 413 }
      );
    }

    const headers = [
      "Kode SKU",
      "Nama Barang",
      "Kategori",
      "Subkategori",
      "Jenis Harga",
      "Harga Tetap (IDR)",
      "Harga Minimal (IDR)",
      "Harga Maksimal (IDR)",
      "Satuan Produk",
      "Deskripsi Lengkap",
      "Foto URL",
      "Stok",
      "Tersedia",
      "Kalori",
      "Protein",
      "Karbohidrat",
      "Lemak",
    ];
    const rows = products.map((product) => {
      const nutrition =
        typeof product.informasi_gizi === "object" &&
        product.informasi_gizi !== null &&
        !Array.isArray(product.informasi_gizi)
          ? product.informasi_gizi as Record<string, unknown>
          : {};
      return [
        product.kode_produk,
        product.nama_produk,
        product.kategori?.nama_kategori ?? "",
        product.subkategori?.nama_subkategori ?? "",
        product.jenis_harga,
        product.harga?.toNumber() ?? "",
        product.harga_min?.toNumber() ?? "",
        product.harga_max?.toNumber() ?? "",
        product.satuan,
        product.deskripsi,
        product.foto_url ?? "",
        product.stok ?? "",
        product.tersedia ? "TRUE" : "FALSE",
        nutrition.kalori ?? "",
        nutrition.protein ?? "",
        nutrition.karbohidrat ?? "",
        nutrition.lemak ?? "",
      ];
    });
    const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    worksheet["!cols"] = headers.map((header) => ({
      wch: Math.min(Math.max(header.length + 2, 14), 36),
    }));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Data Update SKU");
    const data = XLSX.write(workbook, { bookType: "xlsx", type: "buffer" });

    return new Response(data, {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition":
          'attachment; filename="Data_Produk_Update_SKU.xlsx"',
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Tidak berizin." }, { status: 401 });
    }
    console.error("Ekspor update SKU error:", error);
    return NextResponse.json(
      { error: "Data produk saat ini tidak dapat diekspor." },
      { status: 500 }
    );
  }
}

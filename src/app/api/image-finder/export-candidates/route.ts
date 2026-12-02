import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireAdmin();

    const { searchParams } = new URL(request.url);
    const brokenIds = (searchParams.get("ids") ?? "")
      .split(",")
      .map((value) => Number(value.trim()))
      .filter((value) => Number.isInteger(value) && value > 0);

    const products = await prisma.produk.findMany({
      where: {
        OR: [
          { foto_url: null },
          { foto_url: "" },
          ...(brokenIds.length > 0 ? [{ id: { in: brokenIds } }] : []),
        ],
      },
      select: {
        kode_produk: true,
        nama_produk: true,
        satuan: true,
        foto_url: true,
        kategori: { select: { nama_kategori: true } },
        subkategori: { select: { nama_subkategori: true } },
      },
      orderBy: { kode_produk: "asc" },
    });

    const rows = products.map((product) => {
      const hasPhoto = Boolean(product.foto_url?.trim());
      return {
        kode_produk: product.kode_produk,
        nama_produk: product.nama_produk,
        kategori: product.kategori?.nama_kategori ?? "",
        subkategori: product.subkategori?.nama_subkategori ?? "",
        satuan: product.satuan,
        status: hasPhoto ? "rusak" : "tanpa_foto",
        foto_url_lama: product.foto_url ?? "",
        foto_url: "",
      };
    });

    return NextResponse.json({ total: rows.length, rows });
  } catch (error) {
    if (error instanceof Error && error.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Tidak berizin." }, { status: 401 });
    }
    console.error("Export candidates error:", error);
    return NextResponse.json({ error: "Gagal menyiapkan data export." }, { status: 500 });
  }
}

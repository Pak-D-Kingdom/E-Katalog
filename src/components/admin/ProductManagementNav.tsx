"use client";

import Link from "next/link";
import { ArrowLeftRight, FileSpreadsheet, History, Package } from "lucide-react";

type ProductManagementNavProps = {
  active?: "products" | "history" | "import";
  productCount?: number;
};

const baseClass = "inline-flex min-h-14 items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium transition-colors";

export default function ProductManagementNav({
  active,
  productCount,
}: ProductManagementNavProps) {
  const selected = active;
  const activeClass = "bg-orange-50 font-bold text-[#172B4D]";
  const idleClass = "text-[#52627A] hover:bg-slate-50";

  return (
    <nav aria-label="Navigasi manajemen produk" className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#DCE4F0] bg-white p-2 shadow-sm">
      <Link
        href="/admin/dashboard/produk"
        aria-current={selected === "products" ? "page" : undefined}
        className={`${baseClass} ${selected === "products" ? activeClass : idleClass}`}
      >
        <Package size={18} className="text-[#C2410C]" />
        Manajemen Produk
        {typeof productCount === "number" && (
          <span className="rounded-full bg-orange-100 px-2.5 py-1 text-[10px] font-bold text-orange-700">
            {productCount} SKU
          </span>
        )}
      </Link>

      <Link
        href="/admin/dashboard/riwayat-harga"
        aria-current={selected === "history" ? "page" : undefined}
        className={`${baseClass} ${selected === "history" ? activeClass : idleClass}`}
      >
        <History size={17} /> Riwayat Perubahan
      </Link>

      <Link href="/admin/dashboard/produk/import" aria-current={selected === "import" ? "page" : undefined} className={`${baseClass} ${selected === "import" ? activeClass : idleClass}`}>
        <FileSpreadsheet size={17} />
        Import Produk Baru <span className="text-xs text-slate-400">(Excel/CSV)</span>
      </Link>

      <Link href="/admin/dashboard/produk/import" aria-current={selected === "import" ? "page" : undefined} className={`${baseClass} ${selected === "import" ? activeClass : idleClass}`}>
        <ArrowLeftRight size={17} />
        Import Update Data <span className="text-xs text-slate-400">(Bulk SKU)</span>
      </Link>
    </nav>
  );
}

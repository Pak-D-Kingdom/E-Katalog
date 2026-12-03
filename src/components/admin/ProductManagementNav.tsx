"use client";

import Link from "next/link";
import { ArrowLeftRight, FileSpreadsheet, History, Package } from "lucide-react";

type ProductManagementNavProps = {
  active?: "products" | "history" | "import" | "update";
  productCount?: number;
};

const baseClass =
  "inline-flex min-h-14 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-3 text-sm font-medium transition-colors";
const iconClass = "shrink-0 text-admin-primary";

export default function ProductManagementNav({
  active,
  productCount,
}: ProductManagementNavProps) {
  const selected = active;
  const activeClass = "bg-admin-tertiary-soft font-bold text-admin-text";
  const idleClass = "text-admin-text-muted hover:bg-admin-neutral-muted";

  return (
    <nav
      aria-label="Navigasi manajemen produk"
      className="flex w-full flex-nowrap items-center gap-1.5 overflow-x-auto rounded-2xl border border-admin-border bg-admin-surface p-2 shadow-sm scrollbar-hide"
    >
      <Link
        href="/admin/dashboard/produk"
        aria-current={selected === "products" ? "page" : undefined}
        className={`${baseClass} ${selected === "products" ? activeClass : idleClass}`}
      >
        <Package size={18} className={iconClass} />
        Manajemen Produk
        {typeof productCount === "number" && (
          <span className="rounded-full bg-admin-tertiary-soft px-2.5 py-1 text-[10px] font-bold text-admin-tertiary">
            {productCount} SKU
          </span>
        )}
      </Link>

      <Link
        href="/admin/dashboard/produk/import?mode=baru#import-produk-baru"
        aria-current={selected === "import" ? "page" : undefined}
        className={`${baseClass} ${selected === "import" ? activeClass : idleClass}`}
      >
        <FileSpreadsheet size={18} className={iconClass} />
        Import Produk Baru{" "}
        <span className="text-xs text-admin-text-muted">(Excel/CSV)</span>
      </Link>

      <Link
        href="/admin/dashboard/produk/import?mode=update#import-update-data"
        aria-current={selected === "update" ? "page" : undefined}
        className={`${baseClass} ${selected === "update" ? activeClass : idleClass}`}
      >
        <ArrowLeftRight size={18} className={iconClass} />
        Import Update Data{" "}
        <span className="text-xs text-admin-text-muted">(Bulk SKU)</span>
      </Link>

      <Link
        href="/admin/dashboard/riwayat-harga"
        aria-current={selected === "history" ? "page" : undefined}
        className={`${baseClass} ${selected === "history" ? activeClass : idleClass}`}
      >
        <History size={18} className={iconClass} />
        Riwayat Perubahan
      </Link>
    </nav>
  );
}

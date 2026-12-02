"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import {
  PlusCircle,
  FolderPlus,
  Download,
  PhoneCall,
  Zap,
  X,
  FileSpreadsheet,
} from "lucide-react";

interface Category {
  id: number;
  nama_kategori: string;
}

interface QuickActionsProps {
  children?: ReactNode;
  onExport?: (
    kategoriId: number | null,
    format: "csv" | "xlsx" | "pdf"
  ) => void;
}

function ActionTooltip({ text, children }: { text: string; children: ReactNode }) {
  return (
    <span className="group relative inline-flex">
      {children}
      <span role="tooltip" className="pointer-events-none absolute left-1/2 top-full z-40 mt-2 w-56 -translate-x-1/2 rounded-lg bg-admin-primary px-3 py-2 text-left text-xs font-medium leading-5 text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
        {text}
      </span>
    </span>
  );
}

export default function QuickActions({
  onExport,
  children,
}: QuickActionsProps) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState("all");
  const [format, setFormat] = useState<"csv" | "xlsx" | "pdf">("csv");
  const [showExport, setShowExport] = useState(false);
  const [categoryError, setCategoryError] = useState("");

  const buttonBase =
    "inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg px-4 py-2 text-[13px] font-semibold transition-all duration-200";

  useEffect(() => {
    async function loadCategories() {
      try {
        const response = await fetch("/api/kategori", {
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error("Gagal mengambil kategori.");
        }

        const data = await response.json();

        setCategories(
          Array.isArray(data.kategori) ? data.kategori : []
        );
      } catch {
        setCategoryError("Kategori gagal dimuat.");
      }
    }

    loadCategories();
  }, []);

  useEffect(() => {
    if (!showExport) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setShowExport(false);
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [showExport]);

  return (
    <section className="h-full rounded-2xl border border-admin-border bg-admin-surface p-5 shadow-sm sm:p-6">
      <div className="mb-4">
        <h2 className="flex items-center gap-2 text-lg font-bold text-admin-primary">
          <Zap size={20} className="text-admin-tertiary" />
          Aksi Cepat Kelola Manajemen Data
        </h2>
        <p className="mt-1 text-xs leading-5 text-admin-text-muted">Arahkan kursor anda untuk melihat keterangan aksi</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
<ActionTooltip text="Tambahkan produk ke katalog dengan mengisi data produk baru.">
  <Link
    href="/admin/dashboard/produk?action=tambah"
    className={`${buttonBase} h-16 w-full flex items-center justify-center gap-2 text-center bg-admin-primary text-white hover:bg-admin-primary-hover`}
  >
    <PlusCircle size={19} />
    <span>Tambah Produk Baru</span>
  </Link>
</ActionTooltip>

<ActionTooltip text="Buat kategori baru untuk mengelompokkan produk katalog.">
  <Link
    href="/admin/dashboard/kategori?action=tambah"
    className={`${buttonBase} h-16 w-full flex items-center justify-center gap-2 text-center bg-admin-tertiary text-white hover:bg-admin-tertiary-hover`}
  >
    <FolderPlus size={19} />
    <span>Tambah Kategori</span>
  </Link>
</ActionTooltip>

<ActionTooltip text="Tambahkan produk baru dari file .xlsx, .xls, atau .csv berdasarkan SKU. SKU yang sudah terdaftar akan dilewati.">
  <Link
    href="/admin/dashboard/produk/import?mode=baru#import-produk-baru"
    className={`${buttonBase} h-16 w-full flex items-center justify-center gap-2 text-center bg-admin-secondary text-white hover:bg-admin-secondary-hover`}
  >
    <FileSpreadsheet size={19} />
    <span>Import Produk Baru</span>
  </Link>
</ActionTooltip>

<ActionTooltip text="Perbarui data produk dari file berdasarkan SKU. Nama dan SKU tidak diubah; SKU yang tidak ditemukan dilewati.">
  <Link
    href="/admin/dashboard/produk/import?mode=update#import-update-data"
    className={`${buttonBase} h-16 w-full flex items-center justify-center gap-2 text-center bg-admin-tertiary text-white hover:bg-admin-tertiary-hover`}
  >
    <FileSpreadsheet size={19} />
    <span>Import Update Data</span>
  </Link>
</ActionTooltip>

<ActionTooltip text="Unduh data katalog berdasarkan kategori dalam format CSV, Excel, atau PDF.">
  <button
    type="button"
    onClick={() => setShowExport(true)}
    className={`${buttonBase} h-16 w-full flex items-center justify-center gap-2 text-center bg-admin-secondary text-white hover:bg-admin-secondary-hover`}
  >
    <Download size={19} />
    <span>Export Data Katalog</span>
  </button>
</ActionTooltip>

<ActionTooltip text="Ubah nomor dan konfigurasi WhatsApp untuk komunikasi B2B.">
  <Link
    href="/admin/dashboard/pengaturan#template-pesan-whatsapp"
    className={`${buttonBase} h-16 w-full flex items-center justify-center gap-2 text-center bg-admin-whatsapp text-white hover:bg-admin-whatsapp-hover`}
  >
    <PhoneCall size={18} />
    <span>Pengaturan WhatsApp</span>
  </Link>
</ActionTooltip>
      </div>

      {children}

      {showExport && createPortal(
        <div
          className="admin-area fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-admin-primary/45 p-3 backdrop-blur-[1px] sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="export-dialog-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowExport(false);
          }}
        >
          <div className="my-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-lg overflow-y-auto rounded-2xl border border-admin-border bg-admin-surface p-5 shadow-2xl sm:max-h-[calc(100dvh-3rem)] sm:p-6">
            <div className="mb-5 flex items-start justify-between gap-3">
              <div>
                <h3 id="export-dialog-title" className="text-lg font-bold text-admin-text">
                  Pengaturan Export Katalog
                </h3>
                <p className="mt-1 text-xs text-admin-text-muted">
                  Pilih kategori dan format data yang ingin diunduh.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowExport(false)}
                className="rounded-md p-2 text-admin-text-muted hover:bg-admin-primary-soft"
                aria-label="Tutup popup export"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-2 block text-xs font-bold text-admin-text">
                  Kategori Produk
                </label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full rounded-md border border-admin-border bg-admin-neutral-muted px-3 py-3 text-xs text-admin-text outline-none focus:border-admin-tertiary"
                >
                  <option value="all">Semua Kategori</option>
                  {categories.map((item) => (
                    <option key={item.id} value={String(item.id)}>
                      {item.nama_kategori}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold text-admin-text">
                  Format File
                </label>
                <select
                  value={format}
                  onChange={(e) =>
                    setFormat(e.target.value as "csv" | "xlsx" | "pdf")
                  }
                  className="w-full rounded-md border border-admin-border bg-admin-neutral-muted px-3 py-3 text-xs text-admin-text outline-none focus:border-admin-tertiary"
                >
                  <option value="csv">CSV (.csv)</option>
                  <option value="xlsx">Excel (.xlsx)</option>
                  <option value="pdf">PDF (.pdf)</option>
                </select>
              </div>
            </div>

            {categoryError && (
              <p className="mt-3 text-xs text-red-600">{categoryError}</p>
            )}

            <div className="mt-6 flex justify-end gap-2 border-t border-admin-border-soft pt-4">
              <button
                type="button"
                onClick={() => setShowExport(false)}
                className="rounded-md bg-admin-primary-soft px-4 py-3 text-xs font-bold text-admin-text hover:bg-admin-primary-soft"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!!categoryError}
                onClick={() => {
                  onExport?.(
                    categoryId === "all" ? null : Number(categoryId),
                    format
                  );
                  setShowExport(false);
                }}
                className="flex items-center gap-2 rounded-md bg-admin-primary px-5 py-3 text-xs font-bold text-white hover:bg-admin-primary-hover disabled:opacity-50"
              >
                <Download size={15} />
                Unduh Data
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </section>
  );
}

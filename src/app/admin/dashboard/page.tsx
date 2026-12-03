
"use client";

import { useEffect, useRef, useState } from "react";

import {
  Activity,
  Boxes,
  ChartNoAxesCombined,
  ClipboardCheck,
  MessageSquare,
  Star,
  ArrowUpRight,
  FileSpreadsheet,
  X,
} from "lucide-react";

import QuickActions from "@/components/admin/dashboard/QuickActions";
import InventoryPortfolio from "@/components/admin/dashboard/InventoryPortfolio";
import DashboardBottom from "@/components/admin/dashboard/DashboardBottom";


function WelcomePanel() {
  return (
    <section className="flex flex-col justify-between gap-5 rounded-2xl border border-admin-border bg-admin-surface p-5 shadow-sm sm:flex-row sm:items-center sm:p-7">
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-admin-primary-soft text-admin-tertiary">
          <ChartNoAxesCombined size={21} />
        </div>

        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-admin-primary sm:text-2xl">
              Pusat Kendali Pengadaan & Pengambilan Keputusan
            </h1>
            <span className="rounded-full bg-admin-tertiary-soft px-2.5 py-1 text-[10px] font-bold text-admin-tertiary">DASHBOARD ADMIN</span>
          </div>

          <p className="mt-1 max-w-2xl text-sm leading-5 text-admin-text-muted">
            Monitoring ketersediaan SKU komersial, pipeline konversi
            WhatsApp, dan aktivasi beranda publik.
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2 self-start sm:self-center">
        <span className="rounded-lg bg-admin-primary-soft px-3 py-2 text-xs font-semibold text-admin-text">E-Katalog MBG</span>
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Sistem Aktif</span>
      </div>
    </section>
  );
}
function Statistics() {
  const [data, setData] = useState({
    produkAktif: 0,
    totalKategori: 0,
    totalSubkategori: 0,
    totalInquiry: 0,
    produkPalingBanyakDibeli: null as {
      namaProduk: string;
      jumlah: number;
    } | null,
  });

  useEffect(() => {
    async function loadStatistics() {
      try {
        const response = await fetch("/api/dashboard/summary");
        if (!response.ok) throw new Error("Gagal mengambil statistik");

        const result = await response.json();
        setData(result);
      } catch (error) {
        console.error("Gagal memuat statistik dashboard:", error);
      }
    }

    loadStatistics();
  }, []);

  const statistics = [
    {
      title: "TOTAL PRODUK AKTIF",
      value: data.produkAktif,
      suffix: "SKU Aktif",
      description: "Data produk dari database",
      icon: ClipboardCheck,
      color: "text-admin-tertiary",
      background: "bg-admin-tertiary-soft",
      footer: "bg-admin-primary-soft",
    },
    {
      title: "STRUKTUR KATALOG",
      value: data.totalKategori,
      suffix: "Kategori Utama",
      description: `Mencakup ${data.totalSubkategori} subkategori terdaftar`,
      icon: Boxes,
      color: "text-admin-text",
      background: "bg-admin-primary-soft",
      footer: "bg-admin-neutral-muted",
    },
    {
      title: "INQUIRY WHATSAPP B2B",
      value: data.totalInquiry,
      suffix: "Permintaan",
      description: "Total permintaan penawaran tercatat",
      icon: MessageSquare,
      color: "text-admin-tertiary",
      background: "bg-admin-tertiary-soft",
      footer: "bg-admin-primary-soft",
    },
    {
      title: "PRODUK PALING BANYAK DIBELI",
      value: data.produkPalingBanyakDibeli?.jumlah ?? 0,
      suffix: "Dibeli",
      description:
        data.produkPalingBanyakDibeli?.namaProduk ??
        "Belum ada data pembelian",
      icon: Star,
      color: "text-admin-tertiary",
      background: "bg-admin-primary-soft",
      footer: "bg-admin-neutral-muted",
    },
  ];

  return (
    <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {statistics.map((item) => {
        const Icon = item.icon;

        return (
          <div
            key={item.title}
            className="relative overflow-hidden rounded-xl border border-admin-border bg-admin-surface p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[9px] font-bold tracking-wide text-admin-text-muted">
                {item.title}
              </p>

              <span className={`rounded-md p-2 ${item.background} ${item.color}`}>
                <Icon size={17} />
              </span>
            </div>

            <div className="mt-3 flex items-baseline gap-1">
              <h2 className="text-3xl font-extrabold tracking-tight text-admin-text">
                {item.value}
              </h2>

              <span className="text-[10px] text-admin-text-muted">
                {item.suffix}
              </span>
            </div>

            <div
              className={`absolute bottom-0 left-0 right-0 min-h-12 px-4 py-2 ${item.footer}`}
            >
              <p className="flex items-center gap-1 text-[10px] font-semibold text-admin-tertiary">
                <ArrowUpRight size={12} />
                {item.description}
              </p>
            </div>

            <div className="h-10" />
          </div>
        );
      })}
    </section>
  );
}
type ProductImportMode = "baru" | "update" | "semua";

type ImportResult = {
  berhasil: number;
  produkBaru?: number;
  hargaBerubah?: number;
  satuanBerubah?: number;
  deskripsiBerubah?: number;
  dataBerubah?: number;
  deskripsiTerbaca?: number;
  deskripsiKosong?: number;
  dilewati?: number;
  gagal: number;
  jenis?: "rekap_subkategori" | "produk";
  mode?: "baru" | "update" | "semua";
  detailGagal: { sheet?: string; baris: number; pesan: string }[];
};

function ProductImportCard({
  mode,
  title,
  description,
}: {
  mode: ProductImportMode;
  title: string;
  description: string;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  function cancelSelectedFile() {
    if (loading) return;

    setFile(null);
    setResult(null);
    setError("");

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  async function handleImport(mode: "baru" | "update" | "semua") {
    if (!file) return;

    setLoading(true);
    setError("");
    setResult(null);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("mode", mode);

      const response = await fetch("/api/produk/import", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Import gagal.");
      }

      setResult(data);
      setFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Terjadi kesalahan saat import."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section id={`aksi-import-${mode}`} className="scroll-mt-28 flex flex-col gap-5 rounded-xl border border-admin-border bg-admin-surface p-5 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-admin-primary-soft text-admin-text">
          <FileSpreadsheet size={21} />
        </div>

        <div>
          <h2 className="text-base font-bold text-admin-text">
            {title}
          </h2>
          <p className="mt-2 text-[11px] text-admin-text-muted">
            Format .xlsx, .xls, atau .csv. Header kolom deskripsi harus
            “Deskripsi” atau “Description”.
          </p>
        </div>
      </div>

      <div className="flex shrink-0 flex-col gap-2 sm:items-end">
        <label className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-admin-primary px-5 text-sm font-bold text-white shadow-sm transition hover:bg-admin-primary-hover">
          <FileSpreadsheet size={17} />
          Pilih File Excel

          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            disabled={loading}
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              setResult(null);
              setError("");
            }}
          />
        </label>

        {file && (
          <>
            <div className="flex max-w-full items-center justify-end gap-2">
              <p className="max-w-[220px] break-all text-right text-xs font-medium text-admin-text">
                File dipilih: {file.name}
              </p>

              <button
                type="button"
                onClick={cancelSelectedFile}
                disabled={loading}
                title="Batalkan pilihan file"
                aria-label="Batalkan pilihan file"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-red-50 text-red-600 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <X size={15} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleImport(mode)}
              disabled={loading}
              className={`flex h-10 items-center justify-center rounded-lg px-5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                mode === "baru"
                  ? "bg-admin-primary text-white hover:bg-admin-primary-hover"
                  : "border border-admin-primary bg-admin-surface text-admin-text hover:bg-admin-neutral-muted"
              }`}
            >
              {loading
                ? mode === "semua"
                  ? "Memproses import katalog dan harga..."
                  : mode === "baru"
                  ? "Mengimport produk baru..."
                  : "Mengupdate data..."
                : mode === "semua"
                ? "Import Katalog dan Harga"
                : mode === "baru"
                ? "Import Produk Baru"
                : "Import Update Data"}
            </button>
          </>
        )}

        {!file && !result && (
          <p className="text-[10px] text-admin-text-muted">
            Pilih file .xlsx, .xls, atau .csv
          </p>
        )}

        {error && (
          <p className="max-w-xs text-xs font-medium text-red-600">
            {error}
          </p>
        )}

        {result && (
          <div className="w-full rounded-lg border border-admin-border bg-admin-neutral-muted p-3 text-xs sm:min-w-64">
            <p className="font-bold text-green-700">
              {result.jenis === "rekap_subkategori"
                ? "Import rekap selesai!"
                : result.mode === "semua"
                  ? "Import katalog dan harga selesai!"
                  : result.mode === "update"
                    ? "Update data selesai!"
                    : "Import produk baru selesai!"}
            </p>
            <p className="mt-1 text-admin-text">
              Berhasil: {result.berhasil} {result.jenis === "rekap_subkategori" ? "rekap" : "produk"}
            </p>
            {result.jenis === "produk" && (
              <>
                <p className="text-admin-text">
                  Produk baru: {result.produkBaru ?? 0}
                </p>
                <p className="text-admin-text">
                  Harga berubah: {result.hargaBerubah ?? 0}
                </p>
                <p className="text-admin-text">
                  Satuan berubah: {result.satuanBerubah ?? 0}
                </p>
                <p className="text-admin-text">
                  Deskripsi berubah: {result.deskripsiBerubah ?? 0}
                </p>
                {(result.mode === "update" || result.mode === "semua") && (
                  <p className="font-semibold text-admin-text">
                    Data diperbarui: {result.dataBerubah ?? 0}
                  </p>
                )}
                <p className="text-admin-text">
                  Deskripsi terbaca: {result.deskripsiTerbaca ?? 0}
                </p>
                <p className="text-admin-text">
                  Baris tanpa deskripsi: {result.deskripsiKosong ?? 0}
                </p>
              </>
            )}
            {result.dilewati ? (
              <p className="text-admin-text-muted">Diabaikan: {result.dilewati} baris total</p>
            ) : null}
            <p className="text-red-600">
              Gagal: {result.gagal} {result.jenis === "rekap_subkategori" ? "rekap" : "produk"}
            </p>

            {result.detailGagal.length > 0 && (
              <div className="mt-2 max-h-32 space-y-1 overflow-y-auto border-t border-admin-border pt-2">
                {result.detailGagal.map((item, index) => (
                  <p key={index} className="text-red-600">
                    {item.sheet
                      ? `Sheet ${item.sheet}, baris ${item.baris}`
                      : `Baris ${item.baris}`}
                    : {item.pesan}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function ImportExcel() {
  return (
    <div id="aksi-import" className="space-y-4">
      <ProductImportCard
        mode="semua"
        title="Import Katalog dan Update Harga"
        description="Satu file Excel untuk semua: produk baru otomatis ditambahkan, produk yang sudah ada otomatis diperbarui jika harga atau detailnya berubah. Nama dan SKU produk lama tidak diubah."
      />
    </div>
  );
}


export default function AdminDashboard() {
  function handleExport(
    kategoriId: number | null,
    format: "csv" | "xlsx" | "pdf"
  ) {
    const params = new URLSearchParams({
      format,
      kategoriId: kategoriId === null
        ? "all"
        : String(kategoriId),
    });

    const exportUrl = `/api/produk/export?${params.toString()}`;

    if (format === "pdf") {
      // PDF dibuka di tab baru untuk dicetak atau disimpan.
      window.open(exportUrl, "_blank");
    } else {
      // CSV dan Excel langsung diunduh.
      window.location.href = exportUrl;
    }
  }

  return (
    <div className="mx-auto min-h-screen max-w-[1680px] space-y-5 bg-admin-neutral p-4 sm:p-6 lg:p-8">
      <WelcomePanel />

      <Statistics />

      <QuickActions onExport={handleExport} />

      <InventoryPortfolio />

      <DashboardBottom />
    </div>
  );
}


"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  CircleAlert,
  CircleMinus,
  CloudUpload,
  Download,
  FileSpreadsheet,
  Hash,
  History,
  KeyRound,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import Swal from "sweetalert2";

type UpdateScope = "price_status" | "complete";
type PreviewSummary = {
  totalSkus: number;
  matchedSkus: number;
  changedSkus: number;
  priceChanges: number;
  categoryChanges: number;
  subcategoryChanges: number;
  duplicateSkuCount: number;
  missingSkuCount: number;
  notFoundCount: number;
  unchangedCount: number;
  invalidCount: number;
};
type PreviewRow = {
  rowNumber: number;
  sheetName: string;
  sku: string;
  productName: string;
  status: "berubah" | "tetap" | "dilewati" | "perlu_diperbaiki";
  changes: Array<{ field: string; before: string; after: string }>;
  message?: string;
};
type PreviewResponse = {
  batchId: string;
  restoreCode: string;
  expiresAt: string;
  scope: UpdateScope;
  summary: PreviewSummary;
  rows: PreviewRow[];
  rowsTruncated: boolean;
  validationIssues: PreviewRow[];
  validationIssuesTruncated: boolean;
  canCommit: boolean;
};
type CommitResponse = {
  batchId: string;
  restoreCode: string;
  status: string;
  totalSkus: number;
  changedSkus: number;
  failedSkus: number;
  details: Array<{ sku: string; message: string }>;
};
type RestorePoint = {
  batchId: string;
  restoreCode: string;
  status: string;
  totalSkus: number;
  changedSkus: number;
  snapshotCount: number;
  createdAt: string | null;
};
type Step = 1 | 2 | 3;

const steps = [
  "1. Unggah Berkas Update",
  "2. Verifikasi Perubahan & Selisih",
  "3. Terapkan Pembaruan Massal",
];

function formatNumber(value: number): string {
  return new Intl.NumberFormat("id-ID").format(value);
}

function formatDate(value: string | null): string {
  if (!value) return "-";
  return new Date(value).toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function formatUploadTime(value: Date | null): string {
  if (!value) return "-";
  return `${new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(value)} WIB`;
}

function StatCard({
  label,
  value,
  note,
  tone = "blue",
}: {
  label: string;
  value: string;
  note?: string;
  tone?: "blue" | "green" | "orange" | "red";
}) {
  const tones = {
    blue: "border-admin-border bg-admin-neutral-muted text-admin-primary",
    green: "border-emerald-100 bg-emerald-50 text-emerald-700",
    orange: "border-orange-100 bg-orange-50 text-orange-700",
    red: "border-red-100 bg-red-50 text-red-700",
  };
  return (
    <div className={`min-w-0 rounded-xl border p-3 ${tones[tone]}`}>
      <p className="text-[9px] font-bold uppercase tracking-wide text-admin-text-muted">
        {label}
      </p>
      <p className="mt-1 break-words text-lg font-black leading-tight">{value}</p>
      {note && (
        <p className="mt-1 text-[10px] leading-4 text-admin-text-muted">
          {note}
        </p>
      )}
    </div>
  );
}

function changeFor(row: PreviewRow, field: string) {
  return row.changes.find((change) => change.field === field);
}

export default function ProductUpdateWizard() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [uploadedAt, setUploadedAt] = useState<Date | null>(null);
  const [scope, setScope] = useState<UpdateScope>("complete");
  const [step, setStep] = useState<Step>(1);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [result, setResult] = useState<CommitResponse | null>(null);
  const [restorePoint, setRestorePoint] = useState<RestorePoint | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [showFullPreview, setShowFullPreview] = useState(false);
  const [loading, setLoading] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    void fetch("/api/produk/import/update", { cache: "no-store" })
      .then(async (response) => {
        const data = (await response.json()) as {
          restorePoint?: RestorePoint | null;
          error?: string;
        };
        if (!response.ok) throw new Error(data.error || "Restore point gagal dimuat.");
        if (active) setRestorePoint(data.restorePoint ?? null);
      })
      .catch((cause: unknown) => {
        if (active) {
          setNotice(
            cause instanceof Error
              ? `Status restore point tidak dapat dimuat: ${cause.message}`
              : "Status restore point tidak dapat dimuat."
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  async function uploadAndPreview(selectedFile: File | null = file) {
    if (!selectedFile) {
      setError("Pilih file Excel atau CSV terlebih dahulu.");
      return;
    }
    if (selectedFile.size > 20 * 1024 * 1024) {
      setError("Ukuran file maksimal 20 MB.");
      return;
    }
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const body = new FormData();
      body.append("file", selectedFile);
      body.append("scope", scope);
      const response = await fetch("/api/produk/import/update", {
        method: "POST",
        body,
      });
      const data = (await response.json()) as PreviewResponse & { error?: string };
      if (!response.ok) throw new Error(data.error || "Pratinjau update gagal dibuat.");
      setPreview(data);
      setResult(null);
      setShowFullPreview(false);
      setStep(1);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Terjadi kesalahan saat membaca file update."
      );
    } finally {
      setLoading(false);
    }
  }

  async function applyUpdates() {
    if (!preview || !preview.canCommit) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/produk/import/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "commit", batchId: preview.batchId }),
      });
      const data = (await response.json()) as CommitResponse & { error?: string };
      if (!response.ok) throw new Error(data.error || "Pembaruan massal gagal.");
      setResult(data);
      setRestorePoint({
        batchId: data.batchId,
        restoreCode: data.restoreCode,
        status: data.status,
        totalSkus: data.totalSkus,
        changedSkus: data.changedSkus,
        snapshotCount: data.changedSkus,
        createdAt: new Date().toISOString(),
      });
      setStep(3);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Pembaruan massal gagal."
      );
    } finally {
      setLoading(false);
    }
  }

  async function rollbackUpdates() {
    if (!restorePoint || restoring) return;
    const confirmation = await Swal.fire({
      title: "Pulihkan snapshot?",
      text: `Pulihkan ${formatNumber(restorePoint.snapshotCount)} perubahan dari ${restorePoint.restoreCode}? Produk yang diubah setelah update tidak akan ditimpa.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "var(--palette-admin-primary)",
      cancelButtonColor: "var(--palette-admin-text-muted)",
      confirmButtonText: "Ya, pulihkan",
      cancelButtonText: "Batal",
      reverseButtons: true,
    });
    if (!confirmation.isConfirmed) return;

    setRestoring(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/produk/import/update/rollback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batchId: restorePoint.batchId }),
      });
      const data = (await response.json()) as {
        message?: string;
        restored?: number;
        skipped?: number;
        error?: string;
      };
      if (!response.ok) throw new Error(data.error || "Pemulihan gagal.");
      setNotice(
        `${data.message ?? "Pemulihan selesai."} Dipulihkan: ${formatNumber(data.restored ?? 0)}; dilewati: ${formatNumber(data.skipped ?? 0)}.`
      );
      setRestorePoint(null);
      await Swal.fire({
        title: data.skipped ? "Pemulihan selesai sebagian" : "Snapshot berhasil dipulihkan",
        text: `${data.message ?? "Pemulihan selesai."} Dipulihkan: ${formatNumber(data.restored ?? 0)}; dilewati: ${formatNumber(data.skipped ?? 0)}.`,
        icon: data.skipped ? "warning" : "success",
        confirmButtonText: "Mengerti",
      });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Pemulihan gagal.";
      setError(message);
      await Swal.fire({
        title: "Pemulihan gagal",
        text: message,
        icon: "error",
        confirmButtonText: "Mengerti",
      });
    } finally {
      setRestoring(false);
    }
  }

  function resetFile() {
    setFile(null);
    setUploadedAt(null);
    setPreview(null);
    setResult(null);
    setError("");
    setNotice("");
    setStep(1);
    if (inputRef.current) inputRef.current.value = "";
  }

  const previewRows = preview?.rows ?? [];
  const summary = preview?.summary;
  const anomalyCount = summary
    ? summary.invalidCount
    : 0;
  const tableRows = previewRows.slice(0, 4);

  return (
    <div id="import-update-data" className="scroll-mt-24 space-y-4">
      <section className="rounded-2xl border border-admin-border bg-admin-surface p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 rounded bg-sky-100 px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-sky-800">
              <History size={12} />
              Bulk Data Synchronization & Mass Update
            </p>
            <h1 className="mt-2 text-xl font-black text-admin-primary sm:text-2xl">
              Import Update Data Produk (Bulk SKU)
            </h1>
            <p className="mt-1 max-w-3xl text-xs leading-5 text-admin-text-muted">
              Perbarui harga satuan B2B, ketersediaan stok, deskripsi,
              status produk, atau relasi subkategori secara massal via
              file Excel/CSV berbasis pencocokan identitas SKU unik.
            </p>
          </div>
          <div className="flex shrink-0 flex-col gap-2 sm:flex-row lg:w-64 lg:flex-col">
            <button
              type="button"
              onClick={() => setShowGuide((current) => !current)}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-admin-border px-3 text-xs font-semibold text-admin-text hover:bg-admin-neutral-muted"
            >
              <FileSpreadsheet size={14} />
              Panduan Skema Update SKU
            </button>
            <form action="/api/produk/import/update/export" method="get">
              <button
                type="submit"
                className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-admin-primary px-3 text-xs font-bold text-white hover:bg-admin-primary-hover"
              >
                <Download size={14} />
                Download Data Saat Ini untuk Diedit (.xlsx)
              </button>
            </form>
          </div>
        </div>
        {showGuide && (
          <div className="mt-4 rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs leading-5 text-sky-950">
            Gunakan Kode SKU untuk mencocokkan produk. Sel kosong tidak
            mengubah data. Mode parsial hanya menyinkronkan harga dan status;
            mode komprehensif juga menyinkronkan kategori, subkategori,
            deskripsi, satuan, foto, stok, dan informasi gizi. SKU yang tidak
            ditemukan akan dilewati. Baris dengan SKU duplikat atau data
            tidak valid harus diperbaiki sebelum update diterapkan.
          </div>
        )}
      </section>

      <div className="grid gap-2 md:grid-cols-3">
        {steps.map((label, index) => {
          const number = (index + 1) as Step;
          const active = step === number;
          const complete = step > number;
          return (
            <div
              key={label}
              className={`flex min-h-12 items-center gap-2 rounded-xl border px-3 py-2 ${
                active
                  ? "border-admin-primary bg-admin-primary text-white"
                  : complete
                    ? "border-admin-border bg-admin-surface text-admin-text"
                    : "border-admin-border-soft bg-admin-surface text-admin-text-muted"
              }`}
            >
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${
                active ? "bg-white/15" : "bg-admin-neutral-muted"
              }`}>
                {complete ? <CheckCircle2 size={15} /> : <CloudUpload size={15} />}
              </span>
              <span className="text-[10px] font-bold">{label}</span>
              {active && <span className="ml-auto text-[8px] font-bold text-cyan-100">AKTIF</span>}
            </div>
          );
        })}
      </div>

      {step < 3 && (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(260px,320px)]">
          <div className="space-y-4">
            {step === 1 && (
              <>
                <section className="rounded-2xl border border-admin-border bg-admin-surface p-4 shadow-sm sm:p-5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold text-admin-primary">
                        Pilih Ruang Lingkup Sinkronisasi
                      </h2>
                      <p className="mt-1 text-xs text-admin-text-muted">
                        Tentukan kolom mana saja yang diproses pembaruannya oleh sistem.
                      </p>
                    </div>
                    <span className="rounded bg-admin-neutral-muted px-2 py-1 text-[10px] font-bold text-admin-text-muted">
                      Mode Aman
                    </span>
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setScope("price_status")}
                      className={`rounded-xl border p-3 text-left transition ${
                        scope === "price_status"
                          ? "border-admin-primary bg-admin-primary text-white"
                          : "border-admin-border bg-admin-neutral-muted text-admin-text"
                      }`}
                    >
                      <span className="flex items-start gap-2">
                        <span className={`mt-0.5 h-3 w-3 rounded-full border ${scope === "price_status" ? "border-cyan-300 bg-cyan-300" : "border-admin-text-muted"}`} />
                        <span>
                          <span className="block text-xs font-bold">
                            Perbarui Harga & Status Visibilitas Katalog
                          </span>
                          <span className={`mt-1 block text-[11px] leading-5 ${scope === "price_status" ? "text-white/75" : "text-admin-text-muted"}`}>
                            Paling Cepat — Cocok untuk update fluktuasi harga mingguan vendor & aktivasi yang ditatalog publik.
                          </span>
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setScope("complete")}
                      className={`rounded-xl border p-3 text-left transition ${
                        scope === "complete"
                          ? "border-admin-primary bg-admin-primary text-white"
                          : "border-admin-border bg-admin-neutral-muted text-admin-text"
                      }`}
                    >
                      <span className="flex items-start gap-2">
                        <span className={`mt-0.5 h-3 w-3 rounded-full border ${scope === "complete" ? "border-cyan-300 bg-cyan-300" : "border-admin-text-muted"}`} />
                        <span>
                          <span className="block text-xs font-bold">
                            Pembaruan Lengkap (SKU Komprehensif)
                          </span>
                          <span className={`mt-1 block text-[11px] leading-5 ${scope === "complete" ? "text-white/75" : "text-admin-text-muted"}`}>
                            Mencakup Harga, Deskripsi, Kategori, Satuan UoM, Dimensi, serta Status Publik Katalog.
                          </span>
                          <span className="mt-1 block text-[10px] font-bold text-cyan-300">
                            Mode Terpilih (Direkomendasikan)
                          </span>
                        </span>
                      </span>
                    </button>
                  </div>
                </section>

                <section className="rounded-2xl border border-admin-border bg-admin-surface p-4 shadow-sm sm:p-5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold text-admin-primary">Unggah Berkas Spreadsheet</h2>
                      <p className="mt-1 text-xs text-admin-text-muted">
                        Tarik & lepaskan file Excel atau CSV hasil update di sini
                      </p>
                    </div>
                    <span className="rounded bg-admin-neutral-muted px-2 py-1 text-[10px] text-admin-text-muted">
                      XLSX, XLS, CSV
                    </span>
                  </div>
                  <input
                    ref={inputRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    disabled={loading}
                    onChange={(event) => {
                      const selected = event.currentTarget.files?.[0] ?? null;
                      if (!selected) return;
                      setFile(selected);
                      setUploadedAt(new Date());
                      setPreview(null);
                      setResult(null);
                      setError("");
                      setNotice("");
                      setShowFullPreview(false);
                      event.currentTarget.value = "";
                      void uploadAndPreview(selected);
                    }}
                  />
                  <div className="mt-3 flex min-h-44 flex-col items-center justify-center rounded-xl border border-dashed border-admin-border bg-admin-neutral-muted px-4 py-6 text-center">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
                      <FileSpreadsheet size={22} />
                    </span>
                    <p className="mt-2 text-sm font-bold text-admin-primary">
                      Tarik & lepaskan file Excel atau CSV hasil update di sini
                    </p>
                    <p className="mt-1 text-[11px] text-admin-text-muted">
                      Sistem akan mendeteksi SKU yang cocok dan hanya mengambil nilai yang berubah.
                    </p>
                    <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                      {[".XLSX (Microsoft Excel)", ".XLS", ".CSV (UTF-8 Separator Koma)"].map((format) => (
                        <span key={format} className="rounded border border-admin-border bg-white px-2 py-1 text-[9px] text-admin-text-muted">
                          {format}
                        </span>
                      ))}
                    </div>
                    <span className="mt-2 rounded bg-white px-2 py-1 text-[10px] text-admin-text-muted">
                      Maksimal 20 MB / hingga 10.000 SKU
                    </span>
                    <button
                      type="button"
                      onClick={() => inputRef.current?.click()}
                      disabled={loading}
                      className="mt-3 inline-flex h-10 items-center gap-2 rounded-lg bg-admin-primary px-4 text-xs font-bold text-white hover:bg-admin-primary-hover disabled:opacity-60"
                    >
                      <FileSpreadsheet size={14} />
                      Pilih File dari Komputer
                    </button>
                  </div>
                  {file && !preview && (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-admin-border bg-admin-neutral-muted p-3">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-admin-primary">{file.name}</p>
                        <p className="mt-0.5 text-[10px] text-admin-text-muted">
                          Ukuran: {(file.size / (1024 * 1024)).toFixed(1)} MB
                          {" · "}Waktu Unggah: {formatUploadTime(uploadedAt)}
                        </p>
                      </div>
                      {loading ? (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-sky-700">
                          <Loader2 size={13} className="animate-spin" />
                          Membaca dan memverifikasi SKU...
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={resetFile}
                          aria-label="Batalkan pilihan file"
                          className="rounded p-1.5 text-red-600 hover:bg-red-100"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  )}
                  {error && (
                    <p role="alert" className="mt-3 flex items-start gap-2 rounded-lg bg-red-50 p-3 text-xs text-red-700">
                      <CircleAlert size={15} className="mt-0.5 shrink-0" />
                      {error}
                    </p>
                  )}
                </section>

                {preview && summary && (
                  <section className="space-y-3 rounded-2xl border border-admin-border bg-admin-surface p-4 shadow-sm sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-admin-border bg-admin-neutral-muted p-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-700 text-white">
                          <FileSpreadsheet size={17} />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[10px] font-bold text-admin-primary">{file?.name ?? "Berkas update SKU"}</p>
                          <p className="text-[9px] text-admin-text-muted">
                            Ukuran: {file ? (file.size / (1024 * 1024)).toFixed(1) : "0.0"} MB
                            {" · "}Baris Terbaca: {formatNumber(summary.totalSkus)} SKU
                            {" · "}Waktu Unggah: {formatUploadTime(uploadedAt)}
                          </p>
                        </div>
                      </div>
                      <span className="rounded bg-admin-neutral-muted px-2 py-1 text-[9px] font-bold text-admin-text-muted">
                        {file?.name.split(".").pop()?.toUpperCase() ?? "FILE"}
                      </span>
                      <span className={`rounded-full px-2 py-1 text-[9px] font-bold ${preview.canCommit ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
                        <BadgeCheck size={12} className="mr-1 inline" />
                        {preview.canCommit ? `Validasi Berhasil — ${formatNumber(summary.matchedSkus)} SKU Terverifikasi` : `${formatNumber(summary.invalidCount)} SKU perlu diperbaiki`}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                      <StatCard label="SKU Terdeteksi" value={`${formatNumber(summary.matchedSkus)} SKU`} note={`${summary.totalSkus ? Math.round((summary.matchedSkus / summary.totalSkus) * 100) : 0}% Cocok Database`} tone="green" />
                      <StatCard label="Perubahan Harga" value={`${formatNumber(summary.priceChanges)} Item`} note="Harga sebelum → sesudah" tone="orange" />
                      <StatCard label="Perubahan Kategori / Subkategori" value={`${formatNumber(summary.categoryChanges + summary.subcategoryChanges)} Item`} note="Pemetaan ulang subkategori" tone="blue" />
                      <StatCard label="SKU Baru / Anomali" value={anomalyCount === 0 ? "0 Nihil" : `${formatNumber(anomalyCount)} Anomali`} note={`${formatNumber(summary.notFoundCount)} SKU tidak ditemukan akan dilewati`} tone={anomalyCount ? "red" : "green"} />
                    </div>
                    <PreviewTable rows={showFullPreview ? preview.rows : tableRows} totalRows={summary.changedSkus} />
                    {preview.rowsTruncated && (
                      <p className="text-[9px] text-admin-text-muted">
                        Pratinjau menampilkan maksimal 100 SKU yang berubah dari {formatNumber(summary.changedSkus)} SKU.
                      </p>
                    )}
                    <ValidationIssueList
                      issues={preview.validationIssues}
                      truncated={preview.validationIssuesTruncated}
                      totalCount={summary.invalidCount}
                    />
                    {preview.rows.length > 4 && (
                      <button
                        type="button"
                        onClick={() => setShowFullPreview((current) => !current)}
                        className="text-[9px] font-bold text-sky-700 hover:underline"
                      >
                        {showFullPreview ? "Tutup Perbandingan Lengkap" : "Buka Perbandingan Lengkap"}
                      </button>
                    )}
                    <div className="flex flex-wrap justify-between gap-2 border-t border-admin-border pt-3">
                      <button type="button" onClick={resetFile} className="inline-flex h-9 items-center gap-2 rounded-lg border border-admin-border px-3 text-[10px] font-semibold text-admin-text hover:bg-admin-neutral-muted">
                        <RotateCcw size={13} /> Batalkan / Ganti File
                      </button>
                      <button
                        type="button"
                        onClick={() => { setStep(2); setError(""); }}
                        disabled={!preview.canCommit || summary.changedSkus === 0}
                        className="inline-flex h-9 items-center gap-2 rounded-lg bg-admin-primary px-4 text-[10px] font-bold text-white hover:bg-admin-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Lanjutkan ke Verifikasi Perubahan ({formatNumber(summary.matchedSkus)} SKU)
                        <ArrowRight size={13} />
                      </button>
                    </div>
                  </section>
                )}
              </>
            )}

            {step === 2 && preview && summary && (
              <section className="space-y-4 rounded-2xl border border-admin-border bg-admin-surface p-4 shadow-sm sm:p-5">
                <div>
                  <h2 className="text-sm font-bold text-admin-primary">Verifikasi Perubahan & Selisih</h2>
                  <p className="mt-1 text-[10px] leading-5 text-admin-text-muted">
                    Tinjau perubahan sebelum diterapkan. Data produk dan versi terakhirnya akan diperiksa ulang saat konfirmasi.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                  <StatCard label="SKU Terdeteksi" value={`${formatNumber(summary.matchedSkus)} SKU`} tone="green" />
                  <StatCard label="Akan Diperbarui" value={`${formatNumber(summary.changedSkus)} Item`} tone="orange" />
                  <StatCard label="Tidak Berubah" value={`${formatNumber(summary.unchangedCount)} Item`} />
                  <StatCard label="Dilewati / Anomali" value={`${formatNumber(summary.notFoundCount + anomalyCount)} Item`} tone={anomalyCount ? "red" : "blue"} />
                </div>
                <PreviewTable rows={preview.rows} totalRows={summary.changedSkus} showAll />
                {preview.rowsTruncated && (
                  <p className="text-[9px] text-admin-text-muted">
                    Menampilkan maksimal 100 dari {formatNumber(summary.changedSkus)} SKU yang berubah.
                  </p>
                )}
                <ValidationIssueList
                  issues={preview.validationIssues}
                  truncated={preview.validationIssuesTruncated}
                  totalCount={summary.invalidCount}
                />
                {error && (
                  <p role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-xs text-red-700">
                    <CircleAlert size={15} className="mt-0.5 shrink-0" />
                    {error}
                  </p>
                )}
                <div className="flex flex-wrap justify-between gap-2 border-t border-admin-border pt-3">
                  <button type="button" onClick={() => setStep(1)} disabled={loading} className="inline-flex h-9 items-center gap-2 rounded-lg border border-admin-border px-3 text-[10px] font-semibold text-admin-text hover:bg-admin-neutral-muted">
                    <ArrowLeft size={13} /> Kembali ke Pratinjau
                  </button>
                  <button type="button" onClick={() => void applyUpdates()} disabled={loading || !preview.canCommit || summary.changedSkus === 0} className="inline-flex h-9 items-center gap-2 rounded-lg bg-admin-primary px-4 text-[10px] font-bold text-white hover:bg-admin-primary-hover disabled:cursor-not-allowed disabled:opacity-50">
                    {loading ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />}
                    {loading ? "Menerapkan pembaruan..." : `Terapkan Pembaruan Massal (${formatNumber(summary.changedSkus)} SKU)`}
                    {!loading && <ArrowRight size={13} />}
                  </button>
                </div>
              </section>
            )}
          </div>

          <aside className="space-y-4">
            <section className="rounded-2xl border border-admin-border bg-admin-surface p-4 shadow-sm">
              <h2 className="flex items-center gap-2 text-base font-bold text-admin-primary">
                <ShieldCheck size={18} className="text-sky-600" />
                Aturan Aman Sinkronisasi Data Massal
              </h2>
              <ul className="mt-3 space-y-3 text-xs leading-5 text-admin-text-muted">
                <li className="flex gap-2">
                  <KeyRound size={16} className="mt-0.5 shrink-0 text-sky-600" />
                  <span><b className="text-admin-text">Kunci Identitas SKU:</b> Kolom SKU tidak boleh diedit atau dihapus karena merupakan primary key pencocokan database.</span>
                </li>
                <li className="flex gap-2">
                  <CircleMinus size={16} className="mt-0.5 shrink-0 text-sky-600" />
                  <span><b className="text-admin-text">Kolom Kosong Diabaikan:</b> Kolom yang tidak diisi pada file update tidak akan menghapus data yang tersimpan di sistem.</span>
                </li>
                <li className="flex gap-2">
                  <Hash size={16} className="mt-0.5 shrink-0 text-sky-600" />
                  <span><b className="text-admin-text">Format Angka Murni:</b> Angka harga ditulis tanpa simbol atau format mata uang tambahan.</span>
                </li>
                <li className="flex gap-2">
                  <History size={16} className="mt-0.5 shrink-0 text-sky-600" />
                  <span><b className="text-admin-text">Audit Trail Otomatis:</b> Setiap perubahan harga, kategori, satuan, atau deskripsi dicatat ke riwayat perubahan.</span>
                </li>
              </ul>
            </section>
            <section className="rounded-2xl bg-admin-primary p-4 text-white shadow-sm">
              <h2 className="flex items-center gap-2 text-base font-bold">
                <CloudUpload size={17} className="text-cyan-300" />
                Proteksi Rollback & Pemulihan
              </h2>
              {restorePoint ? (
                <>
                  <p className="mt-2 text-xs leading-5 text-white/70">
                    Restore point terakhir · {formatDate(restorePoint.createdAt)}
                  </p>
                  <p className="mt-2 rounded-lg bg-white/10 p-2 text-xs">
                    ID: <b className="font-mono text-cyan-300">{restorePoint.restoreCode}</b>
                    <br />
                    {formatNumber(restorePoint.snapshotCount)} SKU tersimpan
                  </p>
                  <button type="button" onClick={() => void rollbackUpdates()} disabled={restoring} className="mt-3 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-white/20 text-xs font-bold hover:bg-white/10 disabled:opacity-50">
                    {restoring ? <Loader2 size={13} className="animate-spin" /> : <RotateCcw size={13} />}
                    {restoring ? "Memulihkan..." : "Pulihkan Snapshot"}
                  </button>
                </>
              ) : (
                <p className="mt-2 text-xs leading-5 text-white/70">
                  Sistem membuat restore point saat pembaruan diterapkan agar data dapat dipulihkan.
                </p>
              )}
              {(error || notice) && (
                <p role={error ? "alert" : "status"} className={`mt-3 rounded-lg p-2 text-xs leading-5 ${error ? "bg-red-500/20 text-red-100" : "bg-emerald-400/15 text-emerald-100"}`}>
                  {error || notice}
                </p>
              )}
            </section>
          </aside>
        </div>
      )}

      {step === 3 && result && (
        <section className="mx-auto max-w-3xl space-y-4 rounded-2xl border border-admin-border bg-admin-surface p-5 shadow-sm">
          <div className="flex items-start gap-3 rounded-xl border border-emerald-100 bg-emerald-50 p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-700 text-white">
              <BadgeCheck size={20} />
            </span>
            <div>
              <h2 className="text-sm font-bold text-emerald-800">
                {result.failedSkus === 0 ? "Pembaruan massal selesai" : "Pembaruan selesai sebagian"}
              </h2>
              <p className="mt-1 text-[10px] leading-5 text-emerald-800">
                Berhasil memperbarui {formatNumber(result.changedSkus)} SKU dari {formatNumber(result.totalSkus)} baris.
                {result.failedSkus > 0 && ` ${formatNumber(result.failedSkus)} SKU gagal diproses.`}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <StatCard label="SKU Diproses" value={formatNumber(result.totalSkus)} />
            <StatCard label="Berhasil Diubah" value={formatNumber(result.changedSkus)} tone="green" />
            <StatCard label="Gagal" value={formatNumber(result.failedSkus)} tone={result.failedSkus ? "red" : "blue"} />
            <StatCard label="Restore Point" value={result.restoreCode} note="Snapshot tersimpan" />
          </div>
          {result.details.length > 0 && (
            <div className="max-h-44 space-y-1 overflow-y-auto rounded-lg border border-red-100 bg-red-50 p-3">
              {result.details.map((item) => (
                <p key={`${item.sku}-${item.message}`} className="text-[10px] text-red-700">
                  {item.sku}: {item.message}
                </p>
              ))}
            </div>
          )}
          {error && (
            <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>
          )}
          {notice && (
            <p role="status" className="rounded-lg bg-emerald-50 p-3 text-xs text-emerald-700">{notice}</p>
          )}
          <div className="flex flex-wrap justify-between gap-2 border-t border-admin-border pt-3">
            <button type="button" onClick={resetFile} className="inline-flex h-9 items-center gap-2 rounded-lg border border-admin-border px-3 text-[10px] font-semibold text-admin-text hover:bg-admin-neutral-muted">
              <RotateCcw size={13} /> Mulai Update Baru
            </button>
            <button type="button" onClick={() => void rollbackUpdates()} disabled={restoring || !restorePoint} className="inline-flex h-9 items-center gap-2 rounded-lg bg-admin-primary px-4 text-[10px] font-bold text-white hover:bg-admin-primary-hover disabled:opacity-50">
              {restoring ? <Loader2 size={13} className="animate-spin" /> : <RotateCcw size={13} />}
              {restoring ? "Memulihkan..." : "Pulihkan Snapshot"}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

function PreviewTable({
  rows,
  totalRows,
  showAll = false,
}: {
  rows: PreviewRow[];
  totalRows: number;
  showAll?: boolean;
}) {
  const visibleRows = showAll ? rows : rows.slice(0, 4);
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-[10px] font-bold text-admin-primary">
          Pratinjau SKU yang Berubah ({showAll ? "" : "Sampel "}{formatNumber(visibleRows.length)} dari {formatNumber(totalRows)} SKU)
        </p>
        <span className="text-[9px] text-sky-700">
          {showAll ? "Perbandingan nilai sebelum → sesudah" : "Hanya menampilkan data yang berubah"}
        </span>
      </div>
      <div className="overflow-x-auto rounded-lg border border-admin-border">
        <table className="w-full min-w-[840px] border-collapse text-left text-[9px]">
          <thead className="bg-admin-neutral-muted text-admin-text-muted">
            <tr>
              <th className="px-2 py-2 font-bold">SKU / KODE</th>
              <th className="px-2 py-2 font-bold">NAMA PRODUK B2B</th>
              <th className="px-2 py-2 font-bold">PERUBAHAN HARGA (SEBELUM → SESUDAH)</th>
              <th className="px-2 py-2 font-bold">SUBKATEGORI (SEBELUM → SESUDAH)</th>
              <th className="px-2 py-2 font-bold">PERUBAHAN LAINNYA (SEBELUM → SESUDAH)</th>
              <th className="px-2 py-2 font-bold">STATUS</th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-admin-text-muted">
                  Tidak ada SKU dengan perubahan pada file ini.
                </td>
              </tr>
            ) : visibleRows.map((row) => {
              const price = changeFor(row, "Harga B2B");
              const subcategory = changeFor(row, "Subkategori");
              const otherChanges = row.changes.filter(
                (change) => change.field !== "Harga B2B" && change.field !== "Subkategori"
              );
              const status = {
                berubah: ["Berubah", "text-emerald-700"],
                tetap: ["Tetap", "text-admin-text-muted"],
                dilewati: ["Dilewati", "text-amber-700"],
                perlu_diperbaiki: ["Perlu diperbaiki", "text-red-700"],
              }[row.status];
              return (
                <tr key={`${row.sheetName}-${row.rowNumber}-${row.sku}`} className="border-t border-admin-border align-top">
                  <td className="px-2 py-2 font-mono font-bold text-admin-primary">{row.sku || "-"}</td>
                  <td className="px-2 py-2 text-admin-text">{row.productName || "-"}</td>
                  <td className="px-2 py-2">
                    {price ? (
                      <span className="flex flex-wrap items-center gap-1">
                        <span className="text-admin-text-muted line-through">{price.before}</span>
                        <span className="text-admin-text">→ {price.after}</span>
                      </span>
                    ) : <span className="text-admin-text-muted">Tidak berubah</span>}
                  </td>
                  <td className="px-2 py-2">
                    {subcategory ? `${subcategory.before} → ${subcategory.after}` : row.message ?? "Tidak berubah"}
                  </td>
                  <td className="px-2 py-2">
                    {otherChanges.length > 0 ? (
                      <ul className="space-y-1">
                        {otherChanges.map((change) => (
                          <li key={change.field}>
                            <span className="font-semibold">{change.field}:</span>{" "}
                            {change.before} → {change.after}
                          </li>
                        ))}
                      </ul>
                    ) : "—"}
                  </td>
                  <td className={`px-2 py-2 font-bold ${status[1]}`}>
                    {status[0]}
                    {row.message && row.status !== "berubah" && (
                      <span className="mt-1 block font-normal">{row.message}</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ValidationIssueList({
  issues,
  truncated,
  totalCount,
}: {
  issues: PreviewRow[];
  truncated: boolean;
  totalCount: number;
}) {
  if (issues.length === 0) return null;
  return (
    <section className="rounded-lg border border-amber-200 bg-amber-50 p-3">
      <h3 className="text-[10px] font-bold text-amber-900">
        Baris yang Perlu Diperbaiki ({formatNumber(totalCount)})
      </h3>
      <ul className="mt-2 space-y-1 text-[9px] text-amber-900">
        {issues.map((row) => (
          <li key={`${row.sheetName}-${row.rowNumber}-${row.sku}`}>
            Baris {row.rowNumber}{row.sku ? ` · SKU ${row.sku}` : ""}: {row.message}
          </li>
        ))}
      </ul>
      {truncated && (
        <p className="mt-2 text-[9px] text-amber-800">
          Menampilkan maksimal 100 dari {formatNumber(totalCount)} baris bermasalah.
        </p>
      )}
    </section>
  );
}

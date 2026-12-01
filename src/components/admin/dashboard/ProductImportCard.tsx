"use client";

import { useRef, useState } from "react";
import { FileSpreadsheet, X } from "lucide-react";

type ProductImportMode = "baru" | "update";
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

export default function ProductImportCard({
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

  async function handleImport() {
    if (!file) return;
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("mode", mode);
      const response = await fetch("/api/produk/import", { method: "POST", body: formData });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Import gagal.");
      setResult(data);
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan saat import.");
    } finally {
      setLoading(false);
    }
  }

  function cancelSelectedFile() {
    if (loading) return;
    setFile(null);
    setResult(null);
    setError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  return (
    <section className="flex flex-col gap-5 rounded-2xl border border-[#DCE4F0] bg-white p-5 shadow-sm sm:flex-row sm:items-start sm:justify-between sm:p-6">
      <div className="flex min-w-0 items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E8F0FF] text-[#172B4D]"><FileSpreadsheet size={21} /></div>
        <div>
          <h2 className="text-base font-bold text-[#172B4D]">{title}</h2>
          <p className="mt-1 text-sm leading-6 text-[#64748B]">{description}</p>
          <p className="mt-2 text-xs leading-5 text-[#64748B]">Format .xlsx, .xls, atau .csv. Header kolom deskripsi harus “Deskripsi” atau “Description”.</p>
        </div>
      </div>

      <div className="flex shrink-0 flex-col gap-2 sm:items-end">
        <label className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#0F2B5C] px-5 text-sm font-bold text-white shadow-sm transition hover:bg-[#0b2148]">
          <FileSpreadsheet size={17} /> Pilih File Excel
          <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" disabled={loading} onChange={(event) => { setFile(event.target.files?.[0] ?? null); setResult(null); setError(""); }} />
        </label>

        {file ? (
          <>
            <div className="flex max-w-full items-center justify-end gap-2">
              <p className="max-w-[220px] break-all text-right text-xs font-medium text-[#172B4D]">File dipilih: {file.name}</p>
              <button type="button" onClick={cancelSelectedFile} disabled={loading} title="Batalkan pilihan file" aria-label="Batalkan pilihan file" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-red-50 text-red-600 transition hover:bg-red-100 disabled:opacity-50"><X size={15} /></button>
            </div>
            <button type="button" onClick={() => void handleImport()} disabled={loading} className={`flex h-10 items-center justify-center rounded-lg px-5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-60 ${mode === "baru" ? "bg-[#172B4D] text-white hover:bg-[#263F66]" : "border border-[#172B4D] bg-white text-[#172B4D] hover:bg-[#F8FAFD]"}`}>
              {loading ? (mode === "baru" ? "Mengimport produk baru..." : "Mengupdate data...") : (mode === "baru" ? "Import Produk Baru" : "Import Update Data")}
            </button>
          </>
        ) : !result ? (
          <p className="text-[10px] text-[#94A3B8]">Pilih file .xlsx, .xls, atau .csv</p>
        ) : null}

        {error && <p role="alert" className="max-w-xs text-xs font-medium text-red-600">{error}</p>}
        {result && (
          <div className="w-full rounded-lg border border-[#E8ECF4] bg-[#F8FAFD] p-3 text-xs sm:min-w-64">
            <p className="font-bold text-green-700">{result.mode === "update" ? "Update data selesai!" : "Import produk selesai!"}</p>
            <p className="mt-1 text-[#172B4D]">Berhasil: {result.berhasil} produk</p>
            <p className="text-[#172B4D]">Produk baru: {result.produkBaru ?? 0}</p>
            <p className="text-[#172B4D]">Harga berubah: {result.hargaBerubah ?? 0}</p>
            <p className="text-[#172B4D]">Satuan berubah: {result.satuanBerubah ?? 0}</p>
            <p className="text-[#172B4D]">Deskripsi berubah: {result.deskripsiBerubah ?? 0}</p>
            {result.mode === "update" && <p className="font-semibold text-[#172B4D]">Data diperbarui: {result.dataBerubah ?? 0}</p>}
            <p className="text-[#172B4D]">Deskripsi terbaca: {result.deskripsiTerbaca ?? 0}</p>
            <p className="text-[#172B4D]">Baris tanpa deskripsi: {result.deskripsiKosong ?? 0}</p>
            {!!result.dilewati && <p className="text-[#64748B]">Diabaikan: {result.dilewati} baris total</p>}
            <p className="text-red-600">Gagal: {result.gagal} produk</p>
            {result.detailGagal.length > 0 && <div className="mt-2 max-h-32 space-y-1 overflow-y-auto border-t border-[#E8ECF4] pt-2">{result.detailGagal.map((item, index) => <p key={index} className="text-red-600">{item.sheet ? `Sheet ${item.sheet}, baris ${item.baris}` : `Baris ${item.baris}`}: {item.pesan}</p>)}</div>}
          </div>
        )}
      </div>
    </section>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Search,
  RefreshCw,
  Image as ImageIcon,
  Play,
  Pause,
  Square,
  Filter,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  Upload,
  Download,
} from "lucide-react";
import Swal from "sweetalert2";
import { api } from "@/lib/types";
import ResetSearchButton from "@/components/admin/ResetSearchButton";

type Summary = {
  total: number;
  withPhoto: number;
  withoutPhoto: number;
  searched: number;
  notSearched: number;
  menungguReview: number;
  dipilih: number;
  gagal: number;
  tidakDitemukan: number;
  dilewati: number;
  mencari: number;
  belumDicari: number;
};

type Quota = {
  planName: string | null;
  searchesPerMonth: number | null;
  planSearchesLeft: number | null;
  totalSearchesLeft: number | null;
  thisMonthUsage: number | null;
  hourlyLimit: number | null;
  fetchedAt: string;
};

type Candidate = {
  id: number;
  produk_id: number;
  posisi: number;
  judul: string | null;
  image_url: string;
  thumbnail_url: string | null;
  source_url: string | null;
  domain: string | null;
  provider: string;
  relevansi: number;
  dipilih: boolean;
};

type ProductItem = {
  id: number;
  kode_produk: string;
  nama_produk: string;
  satuan: string;
  foto_url: string | null;
  kategori: { id: number; nama_kategori: string } | null;
  subkategori: { id: number; nama_subkategori: string } | null;
  pencarian: {
    status: string;
    query: string | null;
    jumlah_request: number;
    percobaan: number;
    error_terakhir: string | null;
  } | null;
  kandidat: Candidate[];
};

const STATUS_OPTIONS = [
  { value: "all", label: "Semua" },
  { value: "belum_dicari", label: "Belum dicari" },
  { value: "menunggu_review", label: "Menunggu review" },
  { value: "dipilih", label: "Sudah dipilih" },
  { value: "gagal", label: "Gagal" },
  { value: "tidak_ditemukan", label: "Tidak ditemukan" },
  { value: "dilewati", label: "Dilewati" },
];

const STATUS_LABEL: Record<string, string> = {
  belum_dicari: "Belum dicari",
  mencari: "Sedang dicari",
  menunggu_review: "Menunggu review",
  dipilih: "Sudah dipilih",
  gagal: "Gagal",
  tidak_ditemukan: "Tidak ditemukan",
  dilewati: "Dilewati",
};

function relevanceLabel(score: number) {
  if (score >= 60) return "Tinggi";
  if (score >= 35) return "Sedang";
  return "Rendah";
}

function SafeImg({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className={`flex items-center justify-center bg-admin-primary-soft text-admin-tertiary ${className ?? ""}`}>
        <ImageIcon size={18} />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export default function ImageFinderPage() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [quota, setQuota] = useState<Quota | null>(null);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(24);
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [autoSelect, setAutoSelect] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [categories, setCategories] = useState<
    { id: number; nama_kategori: string; total: number; withPhoto: number; withoutPhoto: number }[]
  >([]);
  const [duplicates, setDuplicates] = useState<{
    duplicateGroups: number;
    duplicateProducts: number;
    groups: { name: string; total: number; searched: number; withPhoto: number }[];
    alreadySearchedWithPhoto: number;
    totalProducts: number;
    commonKeywords: { keyword: string; count: number; withoutPhoto: number }[];
  } | null>(null);

  const [limit, setLimit] = useState(10);
  const [candidates, setCandidates] = useState(5);
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [cancelRequested, setCancelRequested] = useState(false);
  const [progress, setProgress] = useState({ processed: 0, success: 0, failed: 0, notFound: 0 });
  const [lastMessage, setLastMessage] = useState("");

  const [importText, setImportText] = useState("");
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [apiKeyStatus, setApiKeyStatus] = useState<{
    hasKey: boolean; source: string; masked: string | null; decryptError?: boolean;
  } | null>(null);
  const [savingKey, setSavingKey] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{
    total: number; updated: number; skipped: number; notFound: number;
    invalid: number; unreachable: number; matchedByLegacySku: number;
  } | null>(null);
  const [checkingImages, setCheckingImages] = useState(false);
  const [brokenIds, setBrokenIds] = useState<number[]>([]);
  const [exporting, setExporting] = useState(false);

  const cancelRef = useRef(false);
  const pausedRef = useRef(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("brokenImageIds");
      const parsed = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        setBrokenIds(parsed.filter((value) => Number.isInteger(value)));
      }
    } catch {
      // Daftar rusak lokal tidak valid; abaikan.
    }
  }, []);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  const loadSummary = useCallback(async () => {
    const data = await api<Summary>("/api/image-finder/summary");
    setSummary(data);
  }, []);

  const loadDuplicates = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (selectedCategoryId) params.set("kategoriId", String(selectedCategoryId));
      const data = await api<{
        duplicateGroups: number;
        duplicateProducts: number;
        groups: { name: string; total: number; searched: number; withPhoto: number }[];
        alreadySearchedWithPhoto: number;
        totalProducts: number;
        commonKeywords: { keyword: string; count: number; withoutPhoto: number }[];
      }>(`/api/image-finder/duplicates${params.toString() ? `?${params.toString()}` : ""}`);
      setDuplicates(data);
    } catch {
      setDuplicates(null);
    }
  }, [selectedCategoryId]);

  const loadCategories = useCallback(async () => {
    try {
      const data = await api<{
        categories: { id: number; nama_kategori: string; total: number; withPhoto: number; withoutPhoto: number }[];
      }>("/api/image-finder/categories");
      setCategories(data.categories);
    } catch {
      setCategories([]);
    }
  }, []);

  const loadQuota = useCallback(async (force = false) => {
    try {
      const data = await api<Quota>(`/api/image-finder/quota${force ? "?force=1" : ""}`);
      setQuota(data);
    } catch {
      setQuota(null);
    }
  }, []);

  const loadApiKey = useCallback(async () => {
    try {
      const data = await api<{
        hasKey: boolean; source: string; masked: string | null; decryptError?: boolean;
      }>("/api/image-finder/serpapi-key");
      setApiKeyStatus(data);
    } catch {
      setApiKeyStatus(null);
    }
  }, []);

  const loadProducts = useCallback(async () => {
    setLoadingProducts(true);
    try {
      const params = new URLSearchParams();
      params.set("status", statusFilter);
      params.set("page", String(page));
      params.set("pageSize", String(pageSize));
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      if (selectedCategoryId) params.set("kategoriId", String(selectedCategoryId));
      const data = await api<{ total: number; products: ProductItem[] }>(
        `/api/image-finder/products?${params.toString()}`
      );
      setProducts(data.products);
      setTotal(data.total);
    } finally {
      setLoadingProducts(false);
    }
  }, [statusFilter, page, pageSize, searchQuery, selectedCategoryId]);

  useEffect(() => {
    loadSummary();
    loadQuota();
    loadProducts();
    loadDuplicates();
    loadCategories();
    loadApiKey();
  }, [loadSummary, loadQuota, loadProducts, loadDuplicates, loadCategories, loadApiKey]);

  useEffect(() => {
    loadProducts();
  }, [statusFilter, page, searchQuery, loadProducts]);

  const availableQuota = quota?.totalSearchesLeft ?? quota?.planSearchesLeft ?? null;

  async function applySame(product: ProductItem) {
    const candidateId = product.kandidat.find((c) => c.dipilih)?.id;
    if (!candidateId) {
      Swal.fire("Info", "Belum ada gambar yang dipilih otomatis untuk produk ini.", "info");
      return;
    }

    const confirm = await Swal.fire({
      title: "Terapkan ke produk dengan nama sama?",
      text: "Gambar akan diterapkan ke produk lain dengan nama yang identik (hanya yang belum punya foto).",
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Terapkan",
      cancelButtonText: "Batal",
    });
    if (!confirm.isConfirmed) return;

    const res = await api<{ applied: number; totalTargets: number }>(
      "/api/image-finder/apply-same",
      {
        method: "POST",
        body: JSON.stringify({
          sourceProductId: product.id,
          candidateId,
          overwrite: false,
        }),
      }
    );

    await loadProducts();
    await loadSummary();
    await loadDuplicates();
    await loadCategories();

    Swal.fire(
      "Selesai",
      `Diterapkan ke ${res.applied} dari ${res.totalTargets} produk target.`,
      "success"
    );
  }

  async function markStatus(productId: number, status: "dilewati" | "tidak_ditemukan" | "belum_dicari") {
    await api("/api/image-finder/status", {
      method: "POST",
      body: JSON.stringify({ productId, status }),
    });
    await loadProducts();
    await loadSummary();
    await loadDuplicates();
    await loadCategories();
  }

  async function runSearch(overrides?: {
    kategoriId?: number | null;
    nameContains?: string;
    autoSelect?: boolean;
    ignoreSelection?: boolean;
  }) {
    if (running) return;
    cancelRef.current = false;
    setCancelRequested(false);
    setPaused(false);
    setRunning(true);
    setProgress({ processed: 0, success: 0, failed: 0, notFound: 0 });
    setLastMessage("");

    try {
      while (!cancelRef.current) {
        if (pausedRef.current) {
          await new Promise((r) => setTimeout(r, 500));
          continue;
        }

        const ids: number[] = [];
        const body: Record<string, unknown> = {
          limit,
          candidates,
          force: false,
          keyword: keyword.trim() || undefined,
          autoSelect: overrides?.autoSelect ?? autoSelect,
        };
        const targetCategory = overrides?.kategoriId ?? selectedCategoryId;
        if (targetCategory) body.kategoriId = targetCategory;
        if (overrides?.nameContains) body.nameContains = overrides.nameContains;
        if (ids.length > 0) body.productIds = ids;

        const res = await api<{
          processed: number;
          stopped: boolean;
          stopReason: string | null;
          truncated?: boolean;
          results: Array<{ productId: number; status: string; error?: string }>;
        }>("/api/image-finder/search-batch", {
          method: "POST",
          body: JSON.stringify(body),
        });

        const success = res.results.filter((r) => r.status === "menunggu_review" || r.status === "dipilih").length;
        const failed = res.results.filter((r) => r.status === "gagal").length;
        const notFound = res.results.filter((r) => r.status === "tidak_ditemukan").length;

        setProgress((prev) => ({
          processed: prev.processed + res.processed,
          success: prev.success + success,
          failed: prev.failed + failed,
          notFound: prev.notFound + notFound,
        }));

        await loadProducts();
        await loadSummary();
        await loadDuplicates();
        await loadCategories();

        if (res.truncated) {
          setLastMessage(`Kuota terbatas: diproses ${res.processed} produk. Sisanya dilewati, ulangi setelah kuota tersedia.`);
        }

        if (res.stopped) {
          if (res.stopReason === "rate_limited" || res.stopReason === "quota") {
            setLastMessage("Kuota atau rate limit tercapai. Lanjutkan nanti.");
          } else if (res.stopReason === "invalid_key") {
            setLastMessage("API key SerpApi tidak valid.");
          }
          break;
        }

        if (res.processed === 0) break;
      }
    } catch (e) {
      setLastMessage(e instanceof Error ? e.message : "Pencarian gagal.");
    } finally {
      setRunning(false);
    }
  }

  function searchByKeyword(keywordValue: string) {
    if (running) return;
    void runSearch({
      kategoriId: selectedCategoryId,
      nameContains: keywordValue,
      autoSelect: true,
      ignoreSelection: true,
    });
  }

  function parseImportItems(text: string): { kode_produk: string; foto_url: string }[] {
    const items: { kode_produk: string; foto_url: string }[] = [];
    const trimmed = text.trim();
    if (!trimmed) return items;

    // Try JSON first
    if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
      try {
        const parsed = JSON.parse(trimmed);
        const arr = Array.isArray(parsed) ? parsed : parsed.items ?? [];
        for (const row of arr) {
          const kode = row.kode_produk ?? row.kode ?? row.code;
          const url = row.foto_url ?? row.url ?? row.foto;
          if (kode && url) items.push({ kode_produk: String(kode).trim(), foto_url: String(url).trim() });
        }
        return items;
      } catch {
        // fall through to SQL/CSV
      }
    }

    // SQL: UPDATE produk SET foto_url = '...' WHERE kode_produk = '...';
    const sqlRegex = /UPDATE\s+produk\s+SET\s+foto_url\s*=\s*'([^']+)'\s+WHERE\s+kode_produk\s*=\s*'([^']+)'/gi;
    let m: RegExpExecArray | null;
    while ((m = sqlRegex.exec(trimmed)) !== null) {
      items.push({ foto_url: m[1], kode_produk: m[2] });
    }
    if (items.length > 0) return items;

    // CSV: header + rows
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length >= 2) {
      const header = lines[0].toLowerCase().split(/[;,]/).map((h) => h.trim());
      const kodeIdx = header.findIndex((h) => h === "kode_produk" || h === "kode" || h === "code");
      const urlIdx = header.findIndex((h) => h === "foto_url" || h === "url" || h === "foto");
      if (kodeIdx >= 0 && urlIdx >= 0) {
        for (let i = 1; i < lines.length; i++) {
          const cols = lines[i].split(/[;,]/).map((c) => c.trim().replace(/^"|"$/g, ""));
          if (cols[kodeIdx] && cols[urlIdx]) {
            items.push({ kode_produk: cols[kodeIdx], foto_url: cols[urlIdx] });
          }
        }
      }
    }
    return items;
  }

  async function handleImport() {
    if (importing) return;
    const items = parseImportItems(importText);
    if (items.length === 0) {
      Swal.fire("Info", "Tidak ada item yang bisa diparse. Periksa format (SQL/JSON/CSV/Excel).", "info");
      return;
    }
    if (items.length > 500) {
      Swal.fire("Terlalu banyak", "Maksimal 500 URL per import. Pecah file menjadi beberapa bagian.", "warning");
      return;
    }
    const confirm = await Swal.fire({
      title: `Import ${items.length} foto URL?`,
      text: "Produk dicocokkan berdasarkan kode_produk. Setiap URL dicek dulu; hanya gambar yang bisa dibuka yang menggantikan foto lama.",
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Import",
      cancelButtonText: "Batal",
    });
    if (!confirm.isConfirmed) return;

    setImporting(true);
    setImportResult(null);
    try {
      const res = await api<{
        total: number; updated: number; skipped: number; notFound: number;
        invalid: number; unreachable: number; matchedByLegacySku: number;
      }>("/api/image-finder/import-foto-url", {
        method: "POST",
        body: JSON.stringify({ items }),
      });
      setImportResult(res);
      await loadSummary();
      Swal.fire(
        "Selesai",
        `Total ${res.total}: diperbarui ${res.updated}, cocok via SKU lama ${res.matchedByLegacySku}, dilewati ${res.skipped}, tidak ditemukan ${res.notFound}, URL tidak valid ${res.invalid}, gambar tidak bisa dibuka ${res.unreachable}.`,
        res.invalid + res.unreachable + res.notFound > 0 ? "warning" : "success"
      );
    } catch (e) {
      Swal.fire("Gagal", e instanceof Error ? e.message : "Import gagal.", "error");
    } finally {
      setImporting(false);
    }
  }

  async function handleCheckImages() {
    if (checkingImages) return;
    setCheckingImages(true);
    try {
      const res = await api<{ total: number; checked: number; broken: number[] }>(
        "/api/produk/check-images",
        { method: "POST" }
      );
      setBrokenIds(res.broken);
      window.localStorage.setItem("brokenImageIds", JSON.stringify(res.broken));
      Swal.fire(
        "Pemeriksaan selesai",
        `${res.broken.length} dari ${res.total} produk memiliki gambar rusak/tidak tersedia.`,
        res.broken.length > 0 ? "warning" : "success"
      );
    } catch (e) {
      Swal.fire("Gagal", e instanceof Error ? e.message : "Gagal mengecek gambar.", "error");
    } finally {
      setCheckingImages(false);
    }
  }

  async function handleExport() {
    if (exporting) return;

    if (brokenIds.length === 0) {
      const proceed = await Swal.fire({
        title: "Belum cek gambar rusak",
        text: "Jalankan Cek Gambar Rusak dulu agar produk bergambar rusak ikut ter-export.",
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: "Cek sekarang",
        cancelButtonText: "Export tanpa cek",
        reverseButtons: true,
      });
      if (proceed.isConfirmed) {
        await handleCheckImages();
        return;
      }
    }

    setExporting(true);
    try {
      const params = new URLSearchParams();
      if (brokenIds.length > 0) params.set("ids", brokenIds.join(","));
      const data = await api<{
        total: number;
        rows: {
          kode_produk: string;
          nama_produk: string;
          kategori: string;
          subkategori: string;
          satuan: string;
          status: string;
          foto_url_lama: string;
          foto_url: string;
        }[];
      }>(`/api/image-finder/export-candidates?${params.toString()}`);

      if (data.rows.length === 0) {
        Swal.fire("Info", "Tidak ada produk tanpa foto atau gambar rusak.", "info");
        return;
      }

      const XLSX = await import("xlsx");
      const sheet = XLSX.utils.json_to_sheet(data.rows, {
        header: [
          "kode_produk",
          "nama_produk",
          "kategori",
          "subkategori",
          "satuan",
          "status",
          "foto_url_lama",
          "foto_url",
        ],
      });
      sheet["!cols"] = [
        { wch: 22 },
        { wch: 48 },
        { wch: 18 },
        { wch: 18 },
        { wch: 10 },
        { wch: 12 },
        { wch: 50 },
        { wch: 50 },
      ];
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, sheet, "Produk");
      XLSX.writeFile(workbook, "produk-gambar-perlu-diperbaiki.xlsx");

      Swal.fire(
        "Selesai",
        `${data.total} produk diekspor. Isi kolom foto_url lalu import kembali file yang sama.`,
        "success"
      );
    } catch (e) {
      Swal.fire("Gagal", e instanceof Error ? e.message : "Gagal membuat file export.", "error");
    } finally {
      setExporting(false);
    }
  }

  async function handleSaveApiKey(valueOverride?: string) {
    if (savingKey) return;
    const value = valueOverride !== undefined ? valueOverride : apiKeyInput;
    setSavingKey(true);
    try {
      const res = await api<{
        hasKey: boolean; source: string; masked: string | null;
      }>("/api/image-finder/serpapi-key", {
        method: "POST",
        body: JSON.stringify({ apiKey: value }),
      });
      setApiKeyStatus(res);
      setApiKeyInput("");
      await loadQuota(true);
      Swal.fire("Berhasil", res.hasKey ? "API key disimpan." : "API key dihapus.", "success");
    } catch (e) {
      Swal.fire("Gagal", e instanceof Error ? e.message : "Gagal menyimpan API key.", "error");
    } finally {
      setSavingKey(false);
    }
  }

  function pause() {
    setPaused(true);
  }
  function resume() {
    setPaused(false);
  }
  function cancel() {
    cancelRef.current = true;
    setCancelRequested(true);
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="min-h-screen space-y-6 bg-admin-neutral p-4 sm:p-6 lg:p-7">
      <section>
        <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-admin-tertiary">
          <ImageIcon size={14} />
          Operational Command & Data Hub
        </p>
        <h1 className="mt-2 text-2xl font-bold leading-tight tracking-tight text-admin-text sm:text-3xl">
          Pencari Gambar Produk
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-admin-text-muted">
          Cari gambar produk via SerpApi Google Images. Sistem otomatis menyimpan gambar dengan relevansi tinggi; produk yang tidak cocok bisa ditinjau manual.
        </p>
      </section>

      {/* Panduan cepat */}
      <section className="rounded-xl border border-admin-border bg-admin-surface p-5">
        <h2 className="text-sm font-bold text-admin-text">Panduan Cepat</h2>
        <ol className="mt-3 grid gap-2 text-sm text-admin-text sm:grid-cols-2 lg:grid-cols-3">
          <li><span className="font-bold text-admin-tertiary">1.</span> Cek sisa kuota SerpApi.</li>
          <li><span className="font-bold text-admin-tertiary">2.</span> Klik <b>Mulai Pencarian Otomatis</b>.</li>
          <li><span className="font-bold text-admin-tertiary">3.</span> Tunggu batch selesai (Pause/Cancel jika perlu).</li>
          <li><span className="font-bold text-admin-tertiary">4.</span> Sistem otomatis menyimpan gambar relevansi tinggi (≥60).</li>
          <li><span className="font-bold text-admin-tertiary">5.</span> Hasil otomatis tersimpan; cek produk di katalog/admin produk.</li>
          <li><span className="font-bold text-admin-tertiary">6.</span> Ulangi sampai kuota habis/selesai.</li>
        </ol>
        <p className="mt-3 text-xs text-admin-text-muted">
          Tip: pilih kategori dan/atau kata kunci; sistem memproses produk tanpa foto secara otomatis.
        </p>
      </section>

      {/* Summary */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {[
          { label: "Total produk", value: summary?.total ?? 0 },
          { label: "Tanpa foto", value: summary?.withoutPhoto ?? 0 },
          { label: "Sudah foto", value: summary?.withPhoto ?? 0 },
          { label: "Sudah dicari", value: summary?.searched ?? 0 },
          { label: "Belum dicari", value: summary?.notSearched ?? 0 },
          { label: "Menunggu review", value: summary?.menungguReview ?? 0 },
          { label: "Gagal", value: summary?.gagal ?? 0 },
          { label: "Tidak ditemukan", value: summary?.tidakDitemukan ?? 0 },
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-admin-border bg-admin-surface p-4">
            <p className="text-[11px] font-semibold text-admin-text-muted">{item.label}</p>
            <p className="mt-1 text-xl font-black text-admin-text">{item.value}</p>
          </div>
        ))}
      </section>

      {/* Statistik nama serupa */}
      <section className="rounded-xl border border-admin-border bg-admin-surface p-5">
        <h2 className="text-sm font-bold text-admin-text">Produk dengan Nama Sama</h2>
        {duplicates ? (
          <>
            <div className="mt-3 grid gap-3 sm:grid-cols-4">
              <div className="rounded-lg bg-admin-neutral p-3">
                <p className="text-[11px] text-admin-text-muted">Kata kunci umum</p>
                <p className="text-lg font-black text-admin-text">{duplicates.commonKeywords.length}</p>
              </div>
              <div className="rounded-lg bg-admin-neutral p-3">
                <p className="text-[11px] text-admin-text-muted">Produk terdampak kata kunci</p>
                <p className="text-lg font-black text-admin-text">
                  {duplicates.commonKeywords.reduce((sum, item) => sum + item.count, 0)}
                </p>
              </div>
              <div className="rounded-lg bg-admin-neutral p-3">
                <p className="text-[11px] text-admin-text-muted">Sudah dicari & punya foto</p>
                <p className="text-lg font-black text-admin-text">{duplicates.alreadySearchedWithPhoto}</p>
              </div>
              <div className="rounded-lg bg-admin-neutral p-3">
                <p className="text-[11px] text-admin-text-muted">Total produk</p>
                <p className="text-lg font-black text-admin-text">{duplicates.totalProducts}</p>
              </div>
            </div>
            {duplicates.groups.length > 0 ? (
              <div className="mt-4 max-h-48 overflow-y-auto rounded-lg border border-admin-border">
                <table className="w-full text-left text-xs">
                  <thead className="bg-admin-neutral text-admin-text-muted">
                    <tr>
                      <th className="px-3 py-2">Nama produk</th>
                      <th className="px-3 py-2">Jumlah</th>
                      <th className="px-3 py-2">Sudah dicari</th>
                      <th className="px-3 py-2">Punya foto</th>
                    </tr>
                  </thead>
                  <tbody>
                    {duplicates.groups.map((group) => (
                      <tr key={group.name} className="border-t border-admin-border">
                        <td className="px-3 py-2 text-admin-text">{group.name}</td>
                        <td className="px-3 py-2">{group.total}</td>
                        <td className="px-3 py-2">{group.searched}</td>
                        <td className="px-3 py-2">{group.withPhoto}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="mt-3 text-xs text-admin-text-muted">Tidak ada produk dengan nama yang sama.</p>
            )}

            <h3 className="mt-4 text-xs font-bold text-admin-text">Kata Kunci Umum</h3>
            {duplicates.commonKeywords.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {duplicates.commonKeywords.map((item) => (
                  <button
                    key={item.keyword}
                    type="button"
                    onClick={() => searchByKeyword(item.keyword)}
                    disabled={running || item.withoutPhoto === 0}
                    className="rounded-full bg-admin-neutral px-3 py-1 text-xs font-semibold text-admin-text hover:bg-admin-neutral-muted disabled:opacity-50"
                    title={`Cari & simpan otomatis untuk produk "${item.keyword}" yang belum punya foto`}
                  >
                    {item.keyword} ({item.count}, {item.withoutPhoto} tanpa foto)
                  </button>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-xs text-admin-text-muted">Belum ada kata kunci yang berulang.</p>
            )}

            <h3 className="mt-4 text-xs font-bold text-admin-text">Produk Tanpa Foto per Kategori</h3>
            {categories.length > 0 ? (
              <div className="mt-2 overflow-x-auto rounded-lg border border-admin-border">
                <table className="w-full text-left text-xs">
                  <thead className="bg-admin-neutral text-admin-text-muted">
                    <tr>
                      <th className="px-3 py-2">Kategori</th>
                      <th className="px-3 py-2">Total</th>
                      <th className="px-3 py-2">Tanpa foto</th>
                      <th className="px-3 py-2">Punya foto</th>
                    </tr>
                  </thead>
                  <tbody>
                    {categories.map((category) => (
                      <tr key={category.id} className="border-t border-admin-border">
                        <td className="px-3 py-2 text-admin-text">{category.nama_kategori}</td>
                        <td className="px-3 py-2">{category.total}</td>
                        <td className="px-3 py-2 font-bold text-admin-tertiary">{category.withoutPhoto}</td>
                        <td className="px-3 py-2">{category.withPhoto}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="mt-2 text-xs text-admin-text-muted">Belum ada data kategori.</p>
            )}
          </>
        ) : (
          <p className="mt-3 text-xs text-admin-text-muted">Memuat statistik...</p>
        )}
      </section>

      {/* Config + Quota */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-admin-border bg-admin-surface p-5">
          <h2 className="text-sm font-bold text-admin-text">Konfigurasi Pencarian</h2>
          <p className="mt-2 text-xs text-admin-text-muted">
            Default aman: 10 produk per batch, 5 kandidat per produk, 5 request bersamaan.
          </p>

          <label className="mt-3 block text-xs font-semibold text-admin-text-muted">
            Kategori
            <select
              value={selectedCategoryId ?? ""}
              onChange={(e) => {
                setSelectedCategoryId(e.target.value ? Number(e.target.value) : null);
                setPage(1);
              }}
              className="field mt-1"
            >
              <option value="">Semua kategori</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.nama_kategori} ({category.withoutPhoto} tanpa foto)
                </option>
              ))}
            </select>
          </label>

          <div className="mt-3">
            <div className="mb-1 flex items-center justify-between gap-2">
              <label
                htmlFor="image-finder-keyword"
                className="text-xs font-semibold text-admin-text-muted"
              >
                Keyword tambahan (opsional)
              </label>
              <ResetSearchButton
                onReset={() => setKeyword("")}
                disabled={running || !keyword.trim()}
              />
            </div>
            <input
              id="image-finder-keyword"
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="contoh: kemasan, resmi, supplier"
              className="field"
            />
          </div>

          <label className="mt-3 flex items-center gap-2 text-xs font-semibold text-admin-text-muted">
            <input
              type="checkbox"
              checked={autoSelect}
              onChange={(e) => setAutoSelect(e.target.checked)}
            />
            Mode otomatis (simpan gambar relevansi tinggi tanpa review)
          </label>

          <div className="mt-3 flex flex-wrap gap-2">
            {!running ? (
              <button
                onClick={() => runSearch()}
                className="inline-flex items-center gap-2 rounded-lg bg-admin-primary px-4 py-2 text-sm font-bold text-white hover:bg-admin-primary-hover"
              >
                <Play size={16} /> Mulai Pencarian Otomatis
              </button>
            ) : (
              <>
                {!paused ? (
                  <button onClick={pause} className="inline-flex items-center gap-2 rounded-lg bg-admin-primary px-4 py-2 text-sm font-bold text-white">
                    <Pause size={16} /> Pause
                  </button>
                ) : (
                  <button onClick={resume} className="inline-flex items-center gap-2 rounded-lg bg-admin-success px-4 py-2 text-sm font-bold text-white">
                    <Play size={16} /> Resume
                  </button>
                )}
                <button onClick={cancel} disabled={cancelRequested} className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
                  <Square size={16} /> Cancel
                </button>
              </>
            )}
            <button
              onClick={() => { loadSummary(); loadProducts(); loadQuota(true); loadDuplicates(); loadCategories(); }}
              className="inline-flex items-center gap-2 rounded-lg border border-admin-border bg-admin-surface px-4 py-2 text-sm font-bold text-admin-text"
            >
              <RefreshCw size={16} /> Refresh
            </button>
          </div>

          <p className="mt-3 text-xs text-admin-text-muted">
            Estimasi request: {limit} produk ≈ {limit} request SerpApi. Produk yang belum selesai diproses otomatis.
          </p>
          <button
            type="button"
            onClick={() => setShowAdvanced((value) => !value)}
            className="mt-3 text-xs font-semibold text-admin-success hover:underline"
          >
            {showAdvanced ? "Sembunyikan pengaturan lanjutan" : "Tampilkan pengaturan lanjutan"}
          </button>

          {showAdvanced && (
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <label className="text-xs font-semibold text-admin-text-muted">
                Jumlah per batch
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={limit}
                  onChange={(e) => setLimit(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                  className="field mt-1"
                />
              </label>
              <label className="text-xs font-semibold text-admin-text-muted">
                Kandidat per produk
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={candidates}
                  onChange={(e) => setCandidates(Math.max(1, Math.min(5, Number(e.target.value) || 1)))}
                  className="field mt-1"
                />
              </label>
              <label className="text-xs font-semibold text-admin-text-muted">
                Concurrency (tetap)
                <input
                  type="number"
                  value={5}
                  disabled
                  className="field mt-1 bg-admin-neutral"
                />
              </label>
            </div>
          )}

          {lastMessage && (
            <p className="mt-2 text-xs font-semibold text-red-600">{lastMessage}</p>
          )}
        </div>

        <div className="rounded-xl border border-admin-border bg-admin-surface p-5">
          <h2 className="text-sm font-bold text-admin-text">Kuota SerpApi</h2>
          {quota ? (
            <div className="mt-3 space-y-1 text-sm text-admin-text">
              <p>Plan: <b>{quota.planName ?? "-"}</b></p>
              <p>Batas per bulan: <b>{quota.searchesPerMonth ?? "-"}</b></p>
              <p>Pencarian bulan ini: <b>{quota.thisMonthUsage ?? "-"}</b></p>
              <p>Sisa plan: <b>{quota.planSearchesLeft ?? "-"}</b></p>
              <p>Sisa total: <b>{quota.totalSearchesLeft ?? "-"}</b></p>
              <p>Batas per jam: <b>{quota.hourlyLimit ?? "-"}</b></p>
              <p className="text-xs text-admin-text-muted">Diperbarui: {new Date(quota.fetchedAt).toLocaleString("id-ID")}</p>
            </div>
          ) : (
            <p className="mt-3 text-sm text-red-600">Kuota tidak dapat dibaca. Proses pencarian diblokir.</p>
          )}
          <p className="mt-3 text-xs text-admin-text-muted">
            Tersedia: <b>{availableQuota ?? "-"}</b> request.
          </p>
        </div>
      </section>

      {/* Progress */}
      {running && (
        <section className="rounded-xl border border-admin-border bg-admin-surface p-5">
          <h2 className="text-sm font-bold text-admin-text">Progress</h2>
          <div className="mt-2 h-2 w-full overflow-hidden rounded bg-admin-neutral-muted">
          <div
            className="h-full bg-admin-primary transition-all"
            style={{ width: `${Math.min(100, progress.processed > 0 ? 100 : 0)}%` }}
          />
        </div>
        <div className="mt-2 grid grid-cols-4 gap-3 text-sm">
            <div>Processed: <b>{progress.processed}</b></div>
            <div>Berhasil: <b className="text-green-600">{progress.success}</b></div>
            <div>Gagal: <b className="text-red-600">{progress.failed}</b></div>
            <div>Tidak ditemukan: <b>{progress.notFound}</b></div>
          </div>
        </section>
      )}

      {/* API Key SerpApi */}
      <section className="rounded-xl border border-admin-border bg-admin-surface p-5">
        <h2 className="text-sm font-bold text-admin-text">API Key SerpApi</h2>
        <p className="mt-2 text-xs text-admin-text-muted">
          Key disimpan terenkripsi di database (server-side). Perubahan berlaku langsung tanpa restart server.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          <span className={`rounded-full px-2 py-0.5 font-semibold ${apiKeyStatus?.hasKey ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
            {apiKeyStatus?.hasKey ? "Terkonfigurasi" : "Belum ada key"}
          </span>
          {apiKeyStatus?.masked && (
            <span className="font-mono text-admin-text">{apiKeyStatus.masked}</span>
          )}
          {apiKeyStatus?.source && (
            <span className="text-admin-text-muted">(sumber: {apiKeyStatus.source})</span>
          )}
          {apiKeyStatus?.decryptError && (
            <span className="text-red-600">Key tersimpan tidak bisa didekripsi. Simpan ulang.</span>
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <input
            type="password"
            value={apiKeyInput}
            onChange={(e) => setApiKeyInput(e.target.value)}
            placeholder="Masukkan SerpApi API key baru"
            className="field flex-1 min-w-[240px] text-sm"
          />
          <button
            onClick={() => void handleSaveApiKey()}
            disabled={savingKey}
            className="inline-flex items-center gap-2 rounded-lg bg-admin-primary px-4 py-2 text-sm font-bold text-white hover:bg-admin-primary-hover disabled:opacity-50"
          >
            {savingKey ? "Menyimpan..." : "Simpan"}
          </button>
          <button
            onClick={() => void handleSaveApiKey("")}
            disabled={savingKey || !apiKeyStatus?.hasKey}
            className="inline-flex items-center gap-2 rounded-lg border border-admin-border bg-admin-surface px-4 py-2 text-sm font-bold text-admin-text hover:bg-admin-neutral-muted disabled:opacity-50"
            title="Hapus key tersimpan (kembali ke env)"
          >
            Hapus
          </button>
        </div>
        <p className="mt-2 text-xs text-admin-text-muted">
          Kosongkan input lalu klik Hapus untuk kembali ke key dari environment.
        </p>
      </section>

      {/* Export produk tanpa/rusak gambar */}
      <section className="rounded-xl border border-[#E5EAF3] bg-white p-5">
        <h2 className="text-sm font-bold text-[#172B4D]">Export Produk Tanpa / Rusak Gambar</h2>
        <p className="mt-2 text-xs text-[#64748B]">
          Kumpulkan produk yang belum punya foto atau fotonya tidak bisa dibuka. Isi kolom <b>foto_url</b> di file Excel,
          lalu import kembali lewat section Import Foto URL di bawah.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg bg-[#F2F5FC] p-3">
            <p className="text-[11px] text-[#64748B]">Tanpa foto</p>
            <p className="text-lg font-black text-[#172B4D]">{summary?.withoutPhoto ?? 0}</p>
          </div>
          <div className="rounded-lg bg-[#F2F5FC] p-3">
            <p className="text-[11px] text-[#64748B]">Gambar rusak</p>
            <p className="text-lg font-black text-[#A83D00]">{brokenIds.length}</p>
          </div>
          <div className="rounded-lg bg-[#F2F5FC] p-3">
            <p className="text-[11px] text-[#64748B]">Total kandidat</p>
            <p className="text-lg font-black text-[#172B4D]">
              {(summary?.withoutPhoto ?? 0) + brokenIds.length}
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            onClick={() => void handleCheckImages()}
            disabled={checkingImages}
            className="inline-flex items-center gap-2 rounded-lg border border-[#E5EAF3] bg-white px-4 py-2 text-sm font-bold text-[#172B4D] hover:bg-[#F4F6FA] disabled:opacity-50"
          >
            <RefreshCw size={16} /> {checkingImages ? "Mengecek gambar..." : "Cek Gambar Rusak"}
          </button>
          <button
            onClick={() => void handleExport()}
            disabled={exporting}
            className="inline-flex items-center gap-2 rounded-lg bg-[#A83D00] px-4 py-2 text-sm font-bold text-white hover:bg-[#873100] disabled:opacity-50"
          >
            <Download size={16} /> {exporting ? "Menyiapkan file..." : "Export Excel"}
          </button>
        </div>
        <p className="mt-2 text-xs text-[#64748B]">
          Hasil cek disimpan di browser ini (sama dengan halaman Produk). Setelah import berhasil, jalankan cek ulang
          agar daftar gambar rusak ter-update.
        </p>
      </section>

      {/* Import Foto URL */}
      <section className="rounded-xl border border-admin-border bg-admin-surface p-5">
        <h2 className="text-sm font-bold text-admin-text">Import Foto URL (SQL/JSON/CSV/Excel)</h2>
        <p className="mt-2 text-xs text-admin-text-muted">
          Tempel isi file atau upload. Format: SQL UPDATE, JSON array, CSV (header kode_produk,foto_url), atau Excel
          (.xlsx) hasil Export di atas. Maksimal 500 URL per import. Setiap URL dicek dulu (harus bisa dibuka dan
          berupa gambar); URL rusak/lookaside dilewati tanpa mengubah foto lama. SKU lama berformat
          PREFIX-NAMA(-NAMA)-NNN dicocokkan lewat nama dan urutan produk.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-admin-primary px-4 py-2 text-sm font-bold text-white hover:bg-admin-primary-hover">
            <Upload size={16} /> Pilih File
            <input
              type="file"
              accept=".sql,.json,.csv,.txt,.xlsx,.xls"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (/\.(xlsx|xls)$/i.test(file.name)) {
                  const XLSX = await import("xlsx");
                  const workbook = XLSX.read(await file.arrayBuffer());
                  const sheet = workbook.Sheets[workbook.SheetNames[0]];
                  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
                  const items = rows
                    .map((row) => ({
                      kode_produk: String(row.kode_produk ?? row.kode ?? "").trim(),
                      foto_url: String(row.foto_url ?? row.url ?? "").trim(),
                    }))
                    .filter((item) => item.kode_produk && item.foto_url);
                  setImportText(JSON.stringify(items));
                  return;
                }
                const reader = new FileReader();
                reader.onload = () => setImportText(String(reader.result ?? ""));
                reader.readAsText(file);
              }}
            />
          </label>
          <span className="text-xs text-admin-text-muted">
            Format: .sql, .json, .csv, .txt, .xlsx, .xls
          </span>
        </div>
        <textarea
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
          rows={6}
          placeholder="Tempel SQL/JSON/CSV di sini..."
          className="field mt-3 w-full font-mono text-xs"
        />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            onClick={handleImport}
            disabled={importing || !importText.trim()}
            className="inline-flex items-center gap-2 rounded-lg bg-admin-primary px-4 py-2 text-sm font-bold text-white hover:bg-admin-primary-hover disabled:opacity-50"
          >
            {importing ? "Mengimpor..." : "Import Foto URL"}
          </button>
          <span className="text-xs text-admin-text-muted">
            Terdeteksi: {parseImportItems(importText).length} item
          </span>
        </div>
        {importResult && (
          <p className="mt-3 text-xs text-admin-text">
            Total {importResult.total}: diperbarui {importResult.updated}, cocok via SKU lama{" "}
            {importResult.matchedByLegacySku}, dilewati {importResult.skipped}, tidak ditemukan{" "}
            {importResult.notFound}, URL tidak valid {importResult.invalid}, gambar tidak bisa dibuka{" "}
            {importResult.unreachable}.
          </p>
        )}
      </section>

      <section className="rounded-xl border border-admin-border bg-admin-surface p-4 text-xs text-admin-text-muted">
        <AlertTriangle size={14} className="inline mr-1" />
        Gambar bersumber dari Google Images via SerpApi. Verifikasi hak penggunaan sebelum dipakai komersial. URL eksternal dapat berubah atau kedaluwarsa; fallback ditampilkan jika gagal dimuat.
      </section>
    </div>
  );
}

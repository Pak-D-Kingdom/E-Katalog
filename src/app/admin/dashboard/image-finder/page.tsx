"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Search,
  RefreshCw,
  Image as ImageIcon,
  Play,
  Pause,
  Square,
  ChevronRight,
  AlertTriangle,
  Upload,
  BookOpen, CircleHelp, Lightbulb, Network, ImageOff, Package, CircleCheck,
  Images, Clock, ScanEye, Eye, GitMerge, ChartPie, SlidersHorizontal,
  ShieldCheck, CloudUpload, Download, Trash2, Save, ChevronDown, X, Copy,
  EyeOff,
} from "lucide-react";
import Swal from "sweetalert2";
import { api } from "@/lib/types";
import ResetSearchButton from "@/components/admin/ResetSearchButton";
import ImageReviewQueue from "@/components/admin/image-finder/ImageReviewQueue";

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
  const [quotaError, setQuotaError] = useState("");
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showGuide, setShowGuide] = useState(true);
  const [showAudit, setShowAudit] = useState(false);
  const [showAllKeywords, setShowAllKeywords] = useState(false);
  const [productError, setProductError] = useState("");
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
  const [showApiKey, setShowApiKey] = useState(false);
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
  const [readingFile, setReadingFile] = useState(false);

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
      setQuotaError("");
    } catch (error) {
      setQuota(null);
      setQuotaError(error instanceof Error ? error.message : "Gagal membaca kuota SerpApi.");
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
    setProductError("");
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
    } catch (e) {
      setProducts([]);
      setTotal(0);
      setProductError(e instanceof Error ? e.message : "Gagal memuat produk.");
    } finally {
      setLoadingProducts(false);
    }
  }, [statusFilter, page, pageSize, searchQuery, selectedCategoryId]);

  useEffect(() => {
    void loadSummary().catch((error) => console.error("Gagal memuat ringkasan Image Finder", error));
    void loadCategories();
    void loadApiKey();
  }, [loadSummary, loadCategories, loadApiKey]);

  useEffect(() => { void loadProducts(); }, [loadProducts]);
  useEffect(() => { void loadDuplicates(); }, [loadDuplicates]);

  useEffect(() => {
    if (apiKeyStatus === null) return;

    if (apiKeyStatus.decryptError) {
      setQuota(null);
      setQuotaError("API key tersimpan tidak bisa didekripsi. Simpan ulang API key.");
      return;
    }

    if (!apiKeyStatus.hasKey) {
      setQuota(null);
      setQuotaError("API key SerpApi belum diatur. Simpan API key pada bagian pengaturan di bawah.");
      return;
    }

    void loadQuota(true);
  }, [apiKeyStatus, loadQuota]);

  const availableQuota = quota?.totalSearchesLeft ?? quota?.planSearchesLeft ?? null;
  const quotaBadge = quota?.planName
    ? quota.planName.toLowerCase().includes("free")
      ? "Free Tier"
      : quota.planName
    : "Belum tersedia";

  const quotaLow = availableQuota !== null && availableQuota > 0 && availableQuota < limit;

  const canCopyMaskedKey = Boolean(apiKeyStatus?.masked);

  async function copyMaskedKey() {
    if (!apiKeyStatus?.masked) return;
    try {
      await navigator.clipboard.writeText(apiKeyStatus.masked);
      Swal.fire("Berhasil", "Token masked berhasil disalin.", "success");
    } catch {
      Swal.fire("Gagal", "Clipboard tidak tersedia.", "error");
    }
  }
  const canSearch =
    !savingKey &&
    apiKeyStatus?.hasKey === true &&
    !apiKeyStatus.decryptError &&
    availableQuota !== null &&
    availableQuota > 0;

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
    if (running || importing || readingFile || checkingImages || exporting) return;
    if (!canSearch) {
      setLastMessage("Pencarian belum dapat dimulai. Periksa API key dan kuota SerpApi.");
      return;
    }
    cancelRef.current = false;
    pausedRef.current = false;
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
      void loadQuota(true);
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
        const arr = Array.isArray(parsed)
          ? parsed
          : typeof parsed === "object" && parsed !== null && "items" in parsed
            ? parsed.items
            : [];
        if (!Array.isArray(arr)) return items;

        for (const row of arr) {
          if (typeof row !== "object" || row === null || Array.isArray(row)) continue;
          const item = row as Record<string, unknown>;
          const kode = item.kode_produk ?? item.kode ?? item.code;
          const url = item.foto_url ?? item.url ?? item.foto;
          if ((typeof kode !== "string" && typeof kode !== "number") || typeof url !== "string") continue;

          const kodeProduk = String(kode).trim();
          const fotoUrl = url.trim();
          if (kodeProduk && fotoUrl) items.push({ kode_produk: kodeProduk, foto_url: fotoUrl });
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
    if (importing || readingFile || running || checkingImages || exporting) return;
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
      await Promise.allSettled([loadSummary(), loadDuplicates(), loadCategories(), loadProducts()]);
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
    if (checkingImages || exporting || importing || running || readingFile) return;
    setCheckingImages(true);
    try {
      const res = await api<{ total: number; checked: number; broken: number[] }>(
        "/api/produk/check-images",
        { method: "POST" }
      );
      setBrokenIds(res.broken);
      try {
        window.localStorage.setItem("brokenImageIds", JSON.stringify(res.broken));
      } catch {
        // Hasil cek tetap tersedia selama halaman terbuka.
      }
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
    if (exporting || checkingImages || importing || running || readingFile) return;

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
      if (proceed.dismiss !== Swal.DismissReason.cancel) return;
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

  async function handleImportFile(file: File) {
    if (importing || readingFile || running || checkingImages || exporting) return;
    setReadingFile(true);
    setImportResult(null);
    try {
      if (/\.(xlsx|xls)$/i.test(file.name)) {
        const XLSX = await import("xlsx");
        const workbook = XLSX.read(await file.arrayBuffer());
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        if (!sheet) throw new Error("File Excel tidak memiliki worksheet.");
        const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
        const items = rows
          .map((row) => ({
            kode_produk: String(row.kode_produk ?? row.kode ?? "").trim(),
            foto_url: String(row.foto_url ?? row.url ?? "").trim(),
          }))
          .filter((item) => item.kode_produk && item.foto_url);
        setImportText(JSON.stringify(items, null, 2));
      } else {
        setImportText(await file.text());
      }
    } catch (e) {
      Swal.fire("Gagal", e instanceof Error ? e.message : "File tidak dapat dibaca.", "error");
    } finally {
      setReadingFile(false);
    }
  }

  async function handleSaveApiKey(valueOverride?: string) {
    if (savingKey) return;
    const value = valueOverride !== undefined ? valueOverride : apiKeyInput;
    setSavingKey(true);
    setShowApiKey(false);
    try {
      const res = await api<{
        hasKey: boolean; source: string; masked: string | null;
      }>("/api/image-finder/serpapi-key", {
        method: "POST",
        body: JSON.stringify({ apiKey: value }),
      });
      setQuota(null);
      setQuotaError("");
      setApiKeyStatus(res);
      setApiKeyInput("");
      Swal.fire("Berhasil", value.trim() ? "API key disimpan." : res.hasKey ? "Key database dihapus; key cadangan masih aktif." : "API key dihapus.", "success");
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

  // Tampilkan nomor awal, akhir, dan halaman di sekitar halaman aktif.
  const currentPage = Math.min(page, totalPages);
  const pageNumbers = Array.from(
    new Set([
      1,
      totalPages,
      ...Array.from({ length: 5 }, (_, index) =>
        Math.max(1, Math.min(currentPage - 2, totalPages - 4)) + index
      ),
    ])
  )
    .filter((number) => number >= 1 && number <= totalPages)
    .sort((a, b) => a - b);

  const fmt = (value: number | null | undefined) =>
    value == null ? "—" : new Intl.NumberFormat("id-ID").format(value);
  const percent = (part: number, whole: number) => whole > 0 ? Math.max(0, Math.min(100, part / whole * 100)) : 0;
  const pctText = (value: number) => new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(value) + "%";
  const totalCount = summary?.total ?? 0;

  const coverage = percent(
    summary?.withPhoto ?? 0,
    totalCount
  );

  const usedPercent =
    quota?.thisMonthUsage != null &&
      quota.searchesPerMonth != null &&
      quota.searchesPerMonth > 0
      ? percent(
        quota.thisMonthUsage,
        quota.searchesPerMonth
      )
      : null;

  const status = apiKeyStatus?.decryptError
    ? {
      text: "API Key Bermasalah",
      cls: "bg-red-100 text-red-700",
    }
    : apiKeyStatus?.hasKey === false
      ? {
        text: "API Key Belum Diatur",
        cls: "bg-red-100 text-red-700",
      }
      : apiKeyStatus === null || availableQuota === null
        ? {
          text: "Status / Kuota Belum Tersedia",
          cls: "bg-admin-neutral text-admin-text-muted",
        }
        : availableQuota <= 0
          ? {
            text: "Kuota SerpApi Habis",
            cls: "bg-red-100 text-red-700",
          }
          : quotaLow
            ? {
              text: "Kuota Terbatas",
              cls: "bg-amber-100 text-amber-800",
            }
            : {
              text: "Node SerpApi: Siap",
              cls: "bg-admin-secondary-soft text-admin-primary",
            };
  const guideSteps = [
    ["Cek Sisa Kuota", "Pastikan kuota bulanan SerpApi mencukupi sebelum menjalankan batch baru."],
    ["Mulai Otomasi", "Klik Mulai Pencarian Otomatis pada kontrol konfigurasi batch."],
    ["Tunggu Batch Selesai", "Pantau antrean pencarian. Gunakan Pause atau Cancel jika diperlukan."],
    ["Auto-Save Relevansi ≥60", "Aktifkan mode otomatis agar kandidat dengan skor relevansi tinggi disimpan."],
    ["Verifikasi Katalog", "Periksa hasil pencarian pada halaman Kelola Produk untuk review akhir."],
    ["Ulangi Siklus", "Lanjutkan hingga produk tanpa foto selesai diproses atau kuota habis."],
  ];
  const stats = [
    { label: "Total Produk", value: summary?.total, icon: Package, tone: "bg-admin-neutral text-admin-text", note: "SKU terdata di database" },
    { label: "Tanpa Foto", value: summary?.withoutPhoto, icon: ImageOff, tone: "bg-admin-secondary-soft text-admin-primary", note: summary ? `${pctText(percent(summary.withoutPhoto, totalCount))} dari total` : "Menunggu data" },
    { label: "Sudah Foto", value: summary?.withPhoto, icon: CircleCheck, tone: "bg-emerald-100 text-admin-success", note: summary ? `${pctText(coverage)} terpetakan` : "Menunggu data" },
    { label: "Sudah Dicari", value: summary?.searched, icon: Images, tone: "bg-orange-100 text-orange-700", note: summary ? `${pctText(percent(summary.searched, totalCount))} dari total` : "Menunggu data" },
    { label: "Belum Dicari", value: summary?.notSearched, icon: Clock, tone: "bg-violet-100 text-violet-700", note: "Antrean belum dicari" },
    { label: "Menunggu Review", value: summary?.menungguReview, icon: ScanEye, tone: "bg-admin-secondary-soft text-admin-primary", note: "" },
  ];
  const keywordTotal = duplicates?.commonKeywords.reduce((sum, item) => sum + item.count, 0);
  const keywords = duplicates?.commonKeywords ?? [];
  const shownKeywords = showAllKeywords ? keywords : keywords.slice(0, 5);
  const importCount = parseImportItems(importText).length;
  const importFormat = !importText.trim() ? "—" : /^[\[{]/.test(importText.trim()) ? "JSON" : /^UPDATE\s/i.test(importText.trim()) ? "SQL" : /(?:kode_produk|kode|code)[;,]/i.test(importText.trim()) ? "CSV" : "Belum dikenali";
  const csvExample = "kode_produk,foto_url\nSKU-CONTOH-001,https://example.com/foto.jpg";
  const jsonExample = JSON.stringify([{ kode_produk: "SKU-CONTOH-001", foto_url: "https://example.com/foto.jpg" }], null, 2);
  const sqlExample = "UPDATE produk SET foto_url = 'https://example.com/foto.jpg' WHERE kode_produk = 'SKU-CONTOH-001';";
  const card = "min-w-0 rounded-2xl border border-admin-border bg-admin-surface p-4 shadow-sm sm:p-5";
  const heading = "flex min-w-0 items-center gap-2 text-base font-bold leading-snug tracking-tight text-admin-text";
  const btn = "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm";
  const primary = `${btn} bg-admin-primary text-white hover:bg-admin-primary-hover`;
  const secondary = `${btn} border border-admin-border bg-admin-neutral text-admin-text hover:bg-admin-neutral-muted`;

  function openAudit(query = "", filter = "all") {
    setSearchQuery(query);
    setStatusFilter(filter);
    setPage(1);
    setShowAudit(true);
  }

  function downloadTemplate() {
    const url = URL.createObjectURL(new Blob([csvExample + "\n"], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "template-import-foto.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="min-h-screen min-w-0 space-y-5 bg-admin-neutral p-3 sm:p-5 lg:p-6 2xl:p-7">
      {/* Header & panduan */}
      <section className="rounded-2xl border border-admin-border bg-gradient-to-r from-admin-surface via-admin-neutral-muted to-admin-secondary-soft p-4 shadow-sm sm:p-6">
        <div className="flex items-start gap-3 sm:gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-admin-neutral text-admin-primary sm:h-14 sm:w-14">
            <ImageIcon size={27} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-admin-primary sm:text-xs"><Network size={14} className="shrink-0" /> Operational Command &amp; Data Hub</p>
            <h1 className="mt-1 text-2xl font-bold leading-tight tracking-tight text-admin-text sm:text-3xl">Pencari Gambar Produk</h1>
            <p className="mt-1.5 max-w-4xl text-sm leading-relaxed text-admin-text-muted">Cari gambar produk via SerpApi Google Images. Sistem dapat menyimpan gambar dengan relevansi tinggi secara otomatis; hasil lainnya dapat ditinjau manual.</p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setShowGuide(v => !v)} aria-expanded={showGuide} aria-controls="image-finder-guide" className={`${secondary} min-h-8 border-0 !px-3 !py-1.5 !text-xs`}><CircleHelp size={15} />{showGuide ? "Tutup Panduan" : "Tampilkan Panduan"}</button>
          <span className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold ${status.cls}`}><span className="h-2 w-2 rounded-full bg-current" />{status.text}</span>
        </div>
        {showGuide && (
          <div id="image-finder-guide" className="mt-5 rounded-xl bg-admin-neutral p-3 sm:p-4 lg:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className={heading}><BookOpen size={18} className="shrink-0 text-admin-tertiary" />Panduan Cepat Otomasi Pencarian</h2>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-admin-text-muted">6 Langkah Operasional</span>
            </div>
            <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {guideSteps.map(([title, description], i) => (
                <li key={title} className="flex min-w-0 items-start gap-3 rounded-xl border border-admin-surface bg-admin-surface p-3 sm:p-4">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-admin-primary text-xs font-bold text-white">{i + 1}</span>
                  <div className="min-w-0"><h3 className="text-sm font-bold leading-snug text-admin-text">{title}</h3><p className="mt-1 text-xs leading-relaxed text-admin-text-muted">{description}</p></div>
                </li>
              ))}
            </ol>
            <div className="mt-3 flex items-start gap-2 rounded-lg bg-admin-secondary-soft p-3 text-xs leading-relaxed text-admin-primary"><Lightbulb size={17} className="shrink-0" /><p><b>Tip Operasional:</b> Pilih kategori spesifik dan/atau kata kunci tambahan. Sistem memprioritaskan produk tanpa foto secara otomatis.</p></div>
          </div>
        )}
      </section>

      {/* Enam kartu statistik */}
      <section aria-label="Ringkasan statistik produk" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {stats.map(({ label, value, icon: Icon, tone, note }, i) => (
          <div key={label} className="min-w-0 rounded-xl border border-admin-border bg-admin-surface p-3 shadow-sm sm:p-4">
            <div className="flex items-start justify-between gap-1.5"><p className="min-w-0 text-xs font-semibold leading-snug text-admin-text-muted">{label}</p><span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${tone}`}><Icon size={17} /></span></div>
            <div className="mt-3 flex flex-wrap items-center gap-2"><p className="text-2xl font-extrabold tracking-tight text-admin-text tabular-nums">{fmt(value)}</p>{i === 1 && summary && totalCount > 0 && summary.withoutPhoto === 0 && <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-admin-success">Lengkap</span>}</div>
            {i === 5 ? <p className="mt-1 text-[11px] leading-relaxed"><span className="text-red-700">Gagal: {fmt(summary?.gagal)}</span><span className="ml-2 text-admin-text-muted">N/F: {fmt(summary?.tidakDitemukan)}</span></p> : <p className={`mt-1 text-[11px] leading-relaxed ${i === 2 ? "text-admin-success" : "text-admin-text-muted"}`}>{note}</p>}
          </div>
        ))}
      </section>

      <ImageReviewQueue />

      {/* Analisis nama dan status kategori */}
      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section className={card}>
          <div className="flex flex-wrap items-start justify-between gap-2"><h2 className={`${heading} flex-1`}><GitMerge size={19} className="shrink-0 text-admin-tertiary" />Produk dengan Nama Sama &amp; Analisis Kata Kunci</h2><span className="rounded-lg bg-admin-neutral px-2 py-1 text-[10px] font-semibold text-admin-text-muted">Dedup Engine</span></div>
          {duplicates ? (
            <>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  {
                    label: "Kata Kunci Umum",
                    val: keywords.length,
                    icon: Search,
                    tooltip: "Jumlah kata kunci umum",
                  },
                  {
                    label: "Kemunculan Kata",
                    val: keywordTotal,
                    icon: GitMerge,
                    tooltip: "Total Kemunculan Kata Kunci",
                  },
                  {
                    label: "Dicari & Berfoto",
                    val: duplicates.alreadySearchedWithPhoto,
                    icon: ImageIcon,
                    tooltip: "Produk yang sudah dicari dan memiliki foto",
                  },
                  {
                    label: "Total Produk",
                    val: duplicates.totalProducts,
                    icon: Package,
                    tooltip: "Total produk terdata",
                  },
                ].map(({ label, val, icon: Icon, tooltip }) => (
                  <div
                    key={label}
                    title={tooltip}
                    className="flex h-full min-w-0 flex-col rounded-xl border border-admin-border bg-admin-neutral p-3 transition-colors hover:border-admin-secondary"
                  >
                    <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-lg bg-admin-surface text-admin-tertiary">
                      <Icon size={17} strokeWidth={1.8} />
                    </div>
                    <p className="min-h-[32px] flex-1 text-[11px] font-medium leading-4 text-admin-text-muted">
                      {label}
                    </p>
                    <p className="mt-1 text-xl font-extrabold leading-none tracking-tight text-admin-text tabular-nums">
                      {fmt(val)}
                    </p>
                  </div>
                ))}
              </div>
              <div className="mt-4 max-h-80 overflow-auto rounded-xl bg-admin-neutral">
                <table className="w-full min-w-[470px] text-left text-xs">
                  <thead className="sticky top-0 bg-admin-neutral-muted text-[10px] uppercase tracking-wide text-admin-text-muted"><tr><th className="px-3 py-3">Nama Produk</th><th className="px-2 py-3 text-center">Jumlah</th><th className="px-2 py-3 text-center">Sudah Dicari</th><th className="px-2 py-3 text-center">Punya Foto</th><th className="px-2 py-3 text-center">Relevansi</th><th className="px-2 py-3 text-center">Aksi</th></tr></thead>
                  <tbody className="divide-y divide-admin-border">
                    {duplicates.groups.length ? duplicates.groups.map(group => (
                      <tr key={group.name} className="hover:bg-admin-surface/70"><td className="px-3 py-3 font-semibold text-admin-text">{group.name}</td><td className="px-2 py-3 text-center">{fmt(group.total)}</td><td className="px-2 py-3 text-center text-admin-text-muted">{fmt(group.searched)}</td><td className="px-2 py-3 text-center font-semibold text-admin-success">{fmt(group.withPhoto)}</td><td className="px-2 py-3 text-center text-admin-text-muted" title="API grup belum menyediakan skor relevansi">—</td><td className="px-2 py-3 text-center"><button type="button" onClick={() => openAudit(group.name)} title={`Lihat produk: ${group.name}`} aria-label={`Lihat produk ${group.name}`} className="rounded-md p-1.5 text-admin-primary hover:bg-admin-surface"><Eye size={17} /></button></td></tr>
                    )) : <tr><td colSpan={6} className="px-3 py-8 text-center text-admin-text-muted">Tidak ada produk dengan nama yang sama.</td></tr>}
                  </tbody>
                </table>
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-2"><h3 className="text-[11px] font-bold uppercase tracking-wide text-admin-text-muted">Kata Kunci Terpopuler &amp; Status Kelengkapan</h3>{keywords.length > 5 && <button type="button" onClick={() => setShowAllKeywords(v => !v)} className="text-xs font-semibold text-admin-tertiary hover:underline">{showAllKeywords ? "Ringkas" : `Lihat semua (${keywords.length})`}</button>}</div>
              <div className="mt-3 flex flex-wrap gap-2">
                {shownKeywords.map(item => <button key={item.keyword} type="button" onClick={() => searchByKeyword(item.keyword)} disabled={running || !canSearch || importing || readingFile || checkingImages || exporting || item.withoutPhoto === 0} title={`Cari dan simpan otomatis untuk produk ${item.keyword} yang belum punya foto`} className="rounded-full bg-admin-neutral px-3 py-1.5 text-left text-xs text-admin-text hover:bg-admin-neutral-muted disabled:cursor-not-allowed disabled:opacity-60"><b>{item.keyword}</b> <span className="text-admin-text-muted">({fmt(item.count)} item, {fmt(item.withoutPhoto)} tanpa foto)</span></button>)}
                {!keywords.length && <p className="text-xs text-admin-text-muted">Belum ada kata kunci yang berulang.</p>}
              </div>
            </>
          ) : <p className="mt-4 rounded-lg bg-admin-neutral p-4 text-sm text-admin-text-muted">Statistik nama dan kata kunci belum tersedia.</p>}
        </section>

        <section className={`${card} flex flex-col`}>
          <div className="flex flex-wrap items-start justify-between gap-2"><h2 className={heading}><Network size={19} className="shrink-0 text-admin-tertiary" />Status Foto per Kategori</h2><span className="rounded-md bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-admin-success">{summary && totalCount > 0 ? `${pctText(coverage)} Selesai` : "Belum tersedia"}</span></div>
          <p className="mt-2 text-xs leading-relaxed text-admin-text-muted">Distribusi kepemilikan aset visual katalog pada setiap klasifikasi master barang.</p>
          <div className="mt-4 space-y-3">
            {categories.map(category => {
              const value = percent(category.withPhoto, category.total);
              return <div key={category.id} className="rounded-lg bg-admin-neutral p-3"><div className="flex flex-wrap items-center justify-between gap-1"><h3 className="text-xs font-bold text-admin-text">{category.nama_kategori}</h3><span className="text-xs font-bold text-admin-success tabular-nums">{fmt(category.withPhoto)} / {fmt(category.total)}</span></div><div role="progressbar" aria-label={`Kelengkapan foto ${category.nama_kategori}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} className="mt-2 h-2 overflow-hidden rounded-full bg-admin-border"><div className="h-full rounded-full bg-admin-success transition-all" style={{ width: `${value}%` }} /></div><div className="mt-2 flex flex-wrap justify-between gap-1 text-[11px] text-admin-text-muted"><span>Tanpa foto: {fmt(category.withoutPhoto)}</span><span>Punya foto: {fmt(category.withPhoto)} ({pctText(value)})</span></div></div>;
            })}
            {!categories.length && <p className="rounded-lg bg-admin-neutral p-4 text-sm text-admin-text-muted">Data kategori belum tersedia.</p>}
          </div>
          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-5 text-[11px] text-admin-text-muted"><span>Data mengikuti pembaruan API</span><button type="button" onClick={() => openAudit()} className="inline-flex items-center gap-1 font-bold text-admin-tertiary hover:underline">Audit Selengkapnya <ChevronRight size={15} /></button></div>
        </section>
      </div>

      {/* Audit opsional, menggunakan endpoint produk yang sudah ada */}
      {showAudit && (
        <section className={card} aria-label="Audit produk">
          <div className="flex items-center justify-between gap-3">
            <h2 className={heading}>
              <Eye size={19} className="text-admin-tertiary" />
              Audit Produk &amp; Kandidat Gambar
            </h2>

            <button
              type="button"
              onClick={() => setShowAudit(false)}
              className={secondary}
            >
              <X size={16} />
              Tutup
            </button>
          </div>
          <p className="mt-2 text-xs text-admin-text-muted">Hasil berdasarkan pencarian nama, status, dan kategori yang dipilih. Skor ditampilkan per kandidat, bukan per grup.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-admin-text-muted">Cari produk<input className="field mt-1 w-full" type="search" autoComplete="off" value={searchQuery} onChange={e => { setSearchQuery(e.target.value); setPage(1); }} placeholder="Nama / kode produk" /></label><label className="text-xs font-semibold text-admin-text-muted">Status<select className="field mt-1 w-full" value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setPage(1); }}>{STATUS_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label></div>
          {loadingProducts ? <p className="mt-4 text-sm text-admin-text-muted">Memuat produk...</p> : productError ? <p className="mt-4 text-sm text-red-700">{productError}</p> : products.length ? <div className="mt-4 grid gap-3 lg:grid-cols-2">{products.map(product => <article key={product.id} className="min-w-0 rounded-xl border border-admin-border p-3"><div className="flex items-start gap-3">{product.foto_url ? <SafeImg key={product.foto_url} src={product.foto_url} alt={product.nama_produk} className="h-16 w-16 shrink-0 rounded-lg object-contain" /> : <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg bg-admin-neutral text-admin-text-muted"><ImageOff size={22} /></div>}<div className="min-w-0"><p className="break-words text-sm font-bold text-admin-text">{product.nama_produk}</p><p className="break-words text-xs text-admin-text-muted">{product.kode_produk}</p><p className="mt-1 text-xs text-admin-text-muted">{STATUS_LABEL[product.pencarian?.status ?? "belum_dicari"] ?? product.pencarian?.status}</p></div></div>{product.kandidat.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{product.kandidat.map(c => <div key={c.id} className="w-24 rounded-lg bg-admin-neutral p-1.5"><SafeImg key={c.thumbnail_url || c.image_url} src={c.thumbnail_url || c.image_url} alt={c.judul ?? product.nama_produk} className="h-16 w-full rounded object-contain" /><p className="mt-1 text-[10px] text-admin-text">{fmt(c.relevansi)} · {relevanceLabel(c.relevansi)}</p>{c.dipilih && <p className="text-[10px] font-bold text-admin-success">Dipilih</p>}</div>)}</div>}<div className="mt-3 flex flex-wrap gap-2">{product.kandidat.some(c => c.dipilih) && <button type="button" disabled={running} onClick={() => void applySame(product).catch(e => Swal.fire("Gagal", e instanceof Error ? e.message : "Gagal menerapkan foto.", "error"))} className={secondary}>Terapkan ke nama sama</button>}{(["dilewati", "tidak_ditemukan", "belum_dicari"] as const).map(s => <button key={s} type="button" disabled={running} onClick={() => void markStatus(product.id, s).catch(e => Swal.fire("Gagal", e instanceof Error ? e.message : "Gagal mengubah status.", "error"))} className={secondary}>{s === "belum_dicari" ? "Reset status" : STATUS_LABEL[s]}</button>)}</div></article>)}</div> : <p className="mt-4 text-sm text-admin-text-muted">Tidak ada produk yang cocok.</p>}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-admin-text-muted">
            <span>{fmt(total)} produk · Halaman {currentPage} / {totalPages}</span>
            <nav aria-label="Pagination audit produk" className="flex flex-wrap items-center gap-1.5">
              {pageNumbers.map((number, index) => (
                <div key={number} className="flex items-center gap-1.5">
                  {index > 0 && number - pageNumbers[index - 1] > 1 && (
                    <span className="px-1 text-admin-text-muted" aria-hidden="true">…</span>
                  )}
                  <button
                    type="button"
                    aria-label={`Halaman ${number}`}
                    aria-current={number === currentPage ? "page" : undefined}
                    disabled={loadingProducts || number === currentPage}
                    onClick={() => setPage(number)}
                    className={`inline-flex h-9 min-w-[36px] items-center justify-center rounded-lg border px-2.5 text-xs font-bold transition-colors ${number === currentPage
                      ? "border-admin-primary bg-admin-primary text-white"
                      : "border-admin-border bg-admin-neutral text-admin-text hover:bg-admin-neutral-muted disabled:opacity-50"
                      } disabled:cursor-default`}
                  >
                    {number}
                  </button>
                </div>
              ))}
            </nav>
          </div>
        </section>
      )}

      {/* Konfigurasi batch + kuota + key */}
      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:items-stretch">
        <section className={`${card} flex flex-col`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className={heading}><SlidersHorizontal size={19} className="shrink-0 text-admin-tertiary" />Konfigurasi Batch Otomatis</h2>
            <span className="rounded-md bg-admin-neutral px-2 py-1 text-[10px] font-semibold text-admin-text-muted">
              Engine SerpApi
            </span> </div>
          <p className="mt-3 text-xs leading-relaxed text-admin-text-muted">Default aman: 10 produk per batch, 5 kandidat per produk, 5 request bersamaan untuk menjaga kuota dan menghindari rate limiting.</p>
          <div className="mt-4 grid min-w-0 items-end gap-4 sm:grid-cols-2">
            {/* Kategori Target */}
            <div className="min-w-0">
              <label
                htmlFor="image-finder-category"
                className="flex min-h-8 items-center text-xs font-semibold text-admin-text"
              >
                Kategori Target
              </label>

              <select
                id="image-finder-category"
                value={selectedCategoryId ?? ""}
                disabled={running}
                onChange={(e) => {
                  setSelectedCategoryId(
                    e.target.value ? Number(e.target.value) : null
                  );
                  setPage(1);
                }}
                className="field mt-1.5 h-11 w-full min-w-0 rounded-lg bg-admin-neutral"
              >
                <option value="">
                  Semua Kategori ({fmt(summary?.total)})
                </option>

                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.nama_kategori} ({fmt(category.withoutPhoto)} tanpa
                    foto)
                  </option>
                ))}
              </select>
            </div>

            {/* Keyword Tambahan */}
            <div className="min-w-0">
              <div className="flex min-h-8 items-center justify-between gap-2">
                <label
                  htmlFor="image-finder-keyword"
                  className="text-xs font-semibold text-admin-text"
                >
                  Keyword Tambahan (Opsional)
                </label>

                <ResetSearchButton
                  onReset={() => setKeyword("")}
                  disabled={running || !keyword.trim()}
                />
              </div>

              <div className="relative mt-1.5">
                <input
                  id="image-finder-keyword"
                  name="product-image-search-keyword"
                  autoComplete="off"
                  type="search"
                  value={keyword}
                  disabled={running}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="Kemasan, resmi, supplier"
                  className="field h-11 w-full min-w-0 rounded-lg bg-admin-neutral pr-10"
                />

                <Search
                  size={17}
                  className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-admin-text-muted"
                />
              </div>
            </div>
          </div>
          <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl bg-admin-neutral p-3"><input type="checkbox" checked={autoSelect} disabled={running} onChange={e => setAutoSelect(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-admin-primary" /><span className="min-w-0"><span className="block text-sm font-bold text-admin-text">Mode Otomatis</span><span className="mt-1 block text-xs leading-relaxed text-admin-text-muted">Simpan gambar relevansi tinggi (≥60) secara otomatis ke master produk tanpa review manual.</span></span></label>
          <button type="button" onClick={() => setShowAdvanced(v => !v)} aria-expanded={showAdvanced} aria-controls="image-finder-advanced" className="mt-4 flex items-start gap-1.5 self-start text-left text-xs font-semibold text-admin-tertiary hover:underline">
            <ChevronDown size={16} className={`shrink-0 transition-transform ${showAdvanced ? "rotate-180" : ""}`} />{showAdvanced
              ? "Sembunyikan Pengaturan Lanjutan"
              : "Tampilkan Pengaturan Lanjutan (Batch, Kandidat, Concurrency)"}</button>
          {showAdvanced && <div id="image-finder-advanced" className="mt-3 grid gap-3 rounded-xl bg-admin-neutral p-3 sm:grid-cols-3"><label className="text-xs font-semibold text-admin-text-muted">Jumlah per batch<input type="number" min={1} max={20} disabled={running} value={limit} onChange={e => setLimit(Math.max(1, Math.min(20, Number(e.target.value) || 1)))} className="field mt-1 w-full" /></label><label className="text-xs font-semibold text-admin-text-muted">Kandidat per produk<input type="number" min={1} max={5} disabled={running} value={candidates} onChange={e => setCandidates(Math.max(1, Math.min(5, Number(e.target.value) || 1)))} className="field mt-1 w-full" /></label><label className="text-xs font-semibold text-admin-text-muted">Concurrency (tetap)<input type="number" value={5} disabled className="field mt-1 w-full bg-admin-neutral" /></label></div>}
          <div className="mt-5 flex flex-1 flex-col justify-end">
            <div className="border-t border-admin-border pt-5">
              {lastMessage && <p role="status" className="mb-3 rounded-lg bg-amber-50 p-3 text-xs font-semibold text-amber-900">{lastMessage}</p>}
              {!canSearch && !running && <p className="mb-3 rounded-lg bg-red-50 p-2.5 text-xs text-red-700">Pencarian diblokir sampai API key dan kuota tersedia.</p>}
              <p className="text-xs leading-relaxed text-admin-text-muted">Estimasi request: <b>{fmt(limit)} produk ≈ {fmt(limit)} request SerpApi.</b>
                <br />Antrean memproses produk yang belum selesai secara otomatis.</p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => { void loadSummary(); void loadProducts(); void loadApiKey(); void loadDuplicates(); void loadCategories(); }} className={secondary}><RefreshCw size={16} />Refresh Data</button>
                {!running ? <button type="button" onClick={() => void runSearch()} disabled={!canSearch || importing || readingFile || checkingImages || exporting} className={`${primary} shadow-sm`}><Play size={16} />Mulai Pencarian Otomatis</button> : <><button type="button" onClick={paused ? resume : pause} className={primary}>{paused ? <Play size={16} /> : <Pause size={16} />}{paused ? "Resume" : "Pause"}</button><button type="button" onClick={cancel} disabled={cancelRequested} className={`${btn} bg-red-600 text-white hover:bg-red-700`}><Square size={16} />{cancelRequested ? "Membatalkan..." : "Cancel"}</button></>}
              </div>
            </div>
          </div>
          {(running || progress.processed > 0) && <div className="mt-4 rounded-xl border border-admin-border bg-admin-neutral p-3"><div className="flex items-center justify-between gap-2"><h3 className="text-sm font-bold text-admin-text">Progress Pencarian</h3><span className="text-xs text-admin-text-muted">{running ? paused ? "Dijeda" : cancelRequested ? "Menunggu batch berhenti" : "Berjalan" : "Berhenti / selesai"}</span></div>{running && !paused && <div className="mt-3 h-2 overflow-hidden rounded-full bg-admin-border"><div className="h-full w-1/3 animate-pulse rounded-full bg-admin-primary" /></div>}<div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">{[{ label: "Diproses", value: progress.processed }, { label: "Berhasil", value: progress.success }, { label: "Gagal", value: progress.failed }, { label: "Tidak ditemukan", value: progress.notFound }].map(item => <div key={item.label}><p className="text-admin-text-muted">{item.label}</p><b className="text-admin-text">{fmt(item.value)}</b></div>)}</div></div>}
        </section>

        <div className="grid min-w-0 content-start gap-4">
          <section className={card}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h2 className={heading}>
                <ChartPie size={19} className="shrink-0 text-admin-tertiary" />
                Monitoring Kuota SerpApi
              </h2>

              <span className={`max-w-full break-words rounded-md px-2 py-1 text-[10px] font-semibold ${quota?.planName ? "bg-amber-50 text-amber-800" : "bg-admin-neutral text-admin-text-muted"}`}>
                {quotaBadge}
              </span>
            </div>

            {/* Struktur kuota selalu tampil, termasuk saat data belum tersedia. */}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <div className="min-w-[145px] flex-1 space-y-1.5 text-xs leading-relaxed text-admin-text-muted">
                <p>Plan Aktif: <b className="text-admin-text">{quota?.planName ?? "—"}</b></p>
                <p>Batas Bulanan: <b className="text-admin-text">{fmt(quota?.searchesPerMonth)} Request</b></p>
                <p>Pencarian Bulan Ini: <b className="text-admin-text">{fmt(quota?.thisMonthUsage)}</b></p>
                <p>
                  Sisa Kuota:{" "}
                  <b className={availableQuota === null ? "text-admin-text" : availableQuota < limit ? "text-red-700" : "text-admin-success"}>
                    {fmt(availableQuota)} Request
                  </b>
                </p>
                <p>Sisa Plan: {fmt(quota?.planSearchesLeft)} · Batas/Jam: {fmt(quota?.hourlyLimit)}</p>
                <p className="pt-1 text-[11px]">
                  Diperbarui:{" "}
                  {quota?.fetchedAt && !Number.isNaN(new Date(quota.fetchedAt).getTime())
                    ? new Date(quota.fetchedAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }) + " WIB"
                    : "—"}
                </p>
              </div>

              <div className="mx-auto w-[112px] shrink-0 text-center">
                <svg viewBox="0 0 120 120" className="h-auto w-full" role="img" aria-label={usedPercent === null ? "Persentase kuota tidak tersedia" : `${pctText(usedPercent)} kuota bulanan terpakai`}>
                  <circle cx="60" cy="60" r="48" fill="none" stroke="var(--palette-admin-border)" strokeWidth="10" />
                  {usedPercent !== null && usedPercent > 0 && (
                    <circle
                      cx="60" cy="60" r="48" fill="none" stroke="var(--palette-admin-primary)" strokeWidth="10"
                      strokeLinecap="round"
                      strokeDasharray={`${(usedPercent / 100) * 2 * Math.PI * 48} ${2 * Math.PI * 48}`}
                      transform="rotate(-90 60 60)"
                    />
                  )}
                  <text x="60" y="57" textAnchor="middle" fill={usedPercent === null ? "var(--palette-admin-text-muted)" : "var(--palette-admin-text)"} fontSize="21" fontWeight="700">
                    {fmt(quota?.thisMonthUsage)}
                  </text>
                  <text x="60" y="74" textAnchor="middle" fill="var(--palette-admin-text-muted)" fontSize="12">
                    / {fmt(quota?.searchesPerMonth)}
                  </text>
                </svg>
                <p className={`mt-1 text-[11px] font-semibold ${usedPercent === null ? "text-admin-text-muted" : "text-admin-tertiary"}`}>
                  {usedPercent === null ? "Belum tersedia" : `${pctText(usedPercent)} Terpakai`}
                </p>
              </div>
            </div>

            {/* Peringatan mengikuti keadaan sebenarnya, bukan angka contoh. */}
            {!quota ? (
              <div role="status" className="mt-4 flex items-start gap-2 rounded-lg bg-red-50 p-3 text-xs leading-relaxed text-red-700">
                <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                <p>
                  {apiKeyStatus === null
                    ? "Status API key SerpApi belum tersedia."
                    : quotaError || (apiKeyStatus.hasKey ? "Kuota SerpApi belum tersedia." : "API key SerpApi belum diatur.")} {" "}
                  Proses pencarian diblokir.
                </p>
              </div>
            ) : availableQuota === null || availableQuota <= 0 || quotaLow ? (
              <div role="status" className="mt-4 flex items-start gap-2 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800">
                <AlertTriangle size={16} className="shrink-0" />
                <span className="flex-1">
                  {availableQuota === null
                    ? "Sisa kuota tidak diketahui."
                    : availableQuota <= 0
                      ? "Kuota habis. Pencarian diblokir."
                      : "Sisa kuota lebih kecil dari ukuran batch. Sesuaikan batch."}
                </span>
                <a href="https://serpapi.com/dashboard" target="_blank" rel="noreferrer" className="shrink-0 font-semibold underline">Kelola</a>
              </div>
            ) : (
              <p className="mt-3 text-xs font-semibold text-admin-success">Kuota tersedia untuk pencarian.</p>
            )}
          </section>
          <section className={card}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h2 className={`${heading} flex-1`}>
                <ShieldCheck size={19} className="shrink-0 text-admin-tertiary" />
                API Key SerpApi Server-Side
              </h2>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold ${apiKeyStatus?.decryptError
                  ? "bg-red-100 text-red-700"
                  : apiKeyStatus?.hasKey
                    ? "bg-emerald-100 text-admin-success"
                    : "bg-admin-neutral text-admin-text-muted"
                  }`}
              >
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" />

                {apiKeyStatus === null
                  ? "Belum tersedia"
                  : apiKeyStatus.decryptError
                    ? "Bermasalah"
                    : apiKeyStatus.hasKey
                      ? "Terkonfigurasi"
                      : "Belum ada key"}
              </span>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-admin-text-muted">
              Key disimpan terenkripsi di database (server-side). Perubahan berlaku langsung
              tanpa restart server.
            </p>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-admin-text">
              <span>
                Token Aktif:{" "}
                <b className="break-all font-mono">{apiKeyStatus?.masked ?? "—"}</b>{" "}
                <span className="text-admin-text-muted">
                  (sumber: {apiKeyStatus?.source ?? "—"})
                </span>
              </span>

              {apiKeyStatus?.hasKey &&
                !apiKeyStatus.decryptError &&
                quota &&
                availableQuota !== null &&
                !savingKey && (
                  <span className="inline-flex items-center gap-1 font-semibold text-admin-success">
                    <CircleCheck size={13} />
                    Kuota terbaca
                  </span>
                )}
            </div>

            {apiKeyStatus?.decryptError && (
              <p className="mt-2 text-xs text-red-700">
                Key tersimpan tidak bisa didekripsi. Simpan ulang.
              </p>
            )}

            <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2">
              <div className="relative min-w-0 flex-[1_1_155px]">
                <input
                  type={showApiKey ? "text" : "password"}
                  name="serpapi-key-new"
                  autoComplete="new-password"
                  aria-label="SerpApi API key baru"
                  value={apiKeyInput}
                  onChange={(e) => {
                    setApiKeyInput(e.target.value);
                    if (!e.target.value) setShowApiKey(false);
                  }}
                  placeholder="Masukkan API key baru"
                  disabled={savingKey || running}
                  className="field h-11 w-full min-w-0 bg-admin-neutral pr-10 font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={() => setShowApiKey((visible) => !visible)}
                  disabled={savingKey || running || !apiKeyInput}
                  aria-label={showApiKey ? "Sembunyikan API key yang diketik" : "Tampilkan API key yang diketik"}
                  title={showApiKey ? "Sembunyikan API key" : "Tampilkan API key"}
                  aria-pressed={showApiKey}
                  className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-lg text-admin-text-muted hover:text-admin-primary disabled:opacity-50"
                >
                  {showApiKey ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>

              <div className="flex max-w-full shrink-0 flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleSaveApiKey()}
                  disabled={savingKey || running || !apiKeyInput.trim()}
                  className={`${primary} h-11 !gap-1.5 !px-2 !text-xs`}
                >
                  <Save size={15} />
                  {savingKey ? "Menyimpan..." : "Simpan"}
                </button>

                <button
                  type="button"
                  onClick={copyMaskedKey}
                  disabled={!canCopyMaskedKey}
                  title="Salin token yang disamarkan"
                  className={`${primary} h-11 !gap-1.5 !px-2 !text-xs`}
                >
                  <Copy size={15} />
                  Salin
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    const confirm = await Swal.fire({
                      title: "Hapus API key tersimpan?",
                      text: "Sistem kembali menggunakan key environment jika tersedia.",
                      icon: "warning",
                      showCancelButton: true,
                      confirmButtonText: "Hapus",
                      cancelButtonText: "Batal",
                    });
                    if (confirm.isConfirmed) await handleSaveApiKey("");
                  }}
                  disabled={
                    savingKey ||
                    running ||
                    !apiKeyStatus?.hasKey ||
                    apiKeyStatus?.source === "env" ||
                    apiKeyStatus?.source === "environment"
                  }
                  className={`${secondary} h-11 !gap-1.5 !px-2 !text-xs`}
                >
                  <Trash2 size={15} />
                  Hapus
                </button>
              </div>
            </div>

            <p className="mt-3 text-[11px] leading-relaxed text-admin-text-muted">
              Klik Hapus untuk kembali ke key dari environment. Key lengkap tidak
              ditampilkan ulang demi keamanan.
            </p>
          </section>
        </div>
      </div>

      {/* Export dan pemeriksaan gambar (fitur terbaru dari main) */}
      <section className={card} aria-label="Export produk tanpa atau rusak gambar">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-admin-neutral text-admin-primary"><Download size={21} /></div>
            <div className="min-w-0">
              <h2 className={heading}>Export Produk Tanpa / Rusak Gambar</h2>
              <p className="mt-1 text-xs leading-relaxed text-admin-text-muted">Kumpulkan produk tanpa foto atau dengan foto yang tidak bisa dibuka. Isi kolom <b>foto_url</b> di file Excel, lalu import kembali melalui panel di bawah.</p>
            </div>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[
            { label: "Tanpa Foto", value: summary?.withoutPhoto, icon: ImageOff, tone: "bg-admin-secondary-soft text-admin-primary" },
            { label: "Gambar Rusak", value: brokenIds.length, icon: AlertTriangle, tone: "bg-amber-100 text-amber-800" },
            { label: "Total Kandidat (Estimasi)", value: summary ? summary.withoutPhoto + brokenIds.length : null, icon: Package, tone: "bg-admin-neutral text-admin-text" },
          ].map(({ label, value, icon: Icon, tone }) => (
            <div key={label} className="flex min-w-0 items-center gap-3 rounded-xl border border-admin-border bg-admin-neutral p-3">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${tone}`}><Icon size={19} /></span>
              <div className="min-w-0"><p className="text-xs font-semibold text-admin-text-muted">{label}</p><p className="mt-1 text-xl font-extrabold tabular-nums text-admin-text">{fmt(value)}</p></div>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => void handleCheckImages()} disabled={checkingImages || exporting || importing || running || readingFile} className={secondary}><RefreshCw size={16} className={checkingImages ? "animate-spin" : ""} />{checkingImages ? "Mengecek gambar..." : "Cek Gambar Rusak"}</button>
          <button type="button" onClick={() => void handleExport()} disabled={exporting || checkingImages || importing || running || readingFile} className={primary}><Download size={16} />{exporting ? "Menyiapkan file..." : "Export Excel"}</button>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-admin-text-muted">Daftar gambar rusak disimpan pada browser ini dan digunakan bersama halaman Produk. Setelah import, jalankan cek ulang agar daftar diperbarui. Jumlah kandidat di atas adalah estimasi sebelum export.</p>
      </section>

      {/* Import foto */}
      <section className={card}>
        <div className="flex items-start gap-3"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-admin-neutral text-admin-primary"><CloudUpload size={23} /></div><div className="min-w-0"><h2 className={heading}>Import Foto URL Secara Massal (SQL / JSON / CSV / Excel)</h2><p className="mt-1 text-xs leading-relaxed text-admin-text-muted">Bypass pencarian Google Images dengan memasukkan mapping URL file eksternal yang sudah siap.</p></div></div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <label className={`${secondary} ${importing || readingFile || running || checkingImages || exporting ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}>
            <Upload size={16} />{readingFile ? "Membaca file..." : "Pilih File"}
            <input type="file" accept=".sql,.json,.csv,.txt,.xlsx,.xls" className="sr-only" disabled={importing || readingFile || running || checkingImages || exporting} onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void handleImportFile(file); }} />
          </label>
          <span className="text-xs text-admin-text-muted">Format didukung: .sql, .json, .csv, .txt, .xlsx, .xls</span>
        </div>
        <p className="mt-4 text-xs leading-relaxed text-admin-text-muted">Tempel isi file atau upload langsung. Format: SQL UPDATE, JSON array, CSV (header <code>kode_produk,foto_url</code>), atau Excel hasil Export. Maksimal <b>500 URL per import</b>. Server memeriksa URL; gambar yang rusak atau tidak valid dilewati tanpa mengubah foto lama. SKU lama berformat PREFIX-NAMA(-NAMA)-NNN dicocokkan lewat nama dan urutan produk.</p>
        <div className="mt-4 overflow-hidden rounded-xl border border-admin-border bg-admin-neutral">
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-3 font-mono text-[10px] text-admin-text-muted"><span className="uppercase tracking-wide">Editor Payload Konten Import</span><span>Baris: {fmt(importText ? importText.split(/\r?\n/).length : 0)} • Format: {importFormat}</span></div>
          <div className="px-2 sm:px-3"><textarea aria-label="Payload import foto URL" value={importText} onChange={e => { setImportText(e.target.value); setImportResult(null); }} disabled={importing || readingFile} rows={8} spellCheck={false} placeholder="Tempel SQL/JSON/CSV atau pilih file Excel..." className="field block min-h-[180px] w-full resize-y rounded-lg bg-admin-surface p-3 font-mono text-xs leading-relaxed" /></div>
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 text-xs">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-2">
              {[
                { label: "Contoh SQL", text: sqlExample },
                { label: "Contoh JSON", text: jsonExample },
                { label: "Contoh CSV", text: csvExample },
              ].map((example, index) => (
                <span key={example.label} className="inline-flex items-center gap-2">
                  {index > 0 && <span aria-hidden="true" className="text-slate-400">•</span>}
                  <button type="button" disabled={importing || readingFile} onClick={() => { setImportText(example.text); setImportResult(null); }} className="font-semibold text-admin-tertiary hover:underline disabled:opacity-50">
                    {example.label}
                  </button>
                </span>
              ))}
              <span className="inline-flex items-center gap-2">
                <span aria-hidden="true" className="text-slate-400">•</span>
                <button type="button" disabled={importing || readingFile} onClick={() => { setImportText(""); setImportResult(null); }} className="font-semibold text-red-700 hover:underline disabled:opacity-50">
                  Bersihkan Area
                </button>
              </span>
            </div>
            <span className="font-mono font-semibold text-admin-text">Terdeteksi: {fmt(importCount)} / 500 item</span>
          </div>
        </div>
        {importCount > 500 && <p role="status" className="mt-3 rounded-lg bg-amber-50 p-3 text-xs font-semibold text-amber-800">Maksimal 500 URL per import. Pecah file menjadi beberapa bagian.</p>}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void handleImport()}
              disabled={importing || readingFile || running || checkingImages || exporting || importCount === 0 || importCount > 500}
              className={primary}
            >
              <CloudUpload size={17} />
              {importing
                ? "Mengimpor..."
                : "Import Foto URL ke Database"}
            </button>
            <span className="text-xs text-admin-text-muted">{importing ? "Sedang memproses data..." : "Data diproses melalui server."}</span>
          </div>
          <button type="button" onClick={downloadTemplate} className="inline-flex items-center gap-1.5 text-xs font-semibold text-admin-text-muted hover:text-admin-primary">
            <Download size={15} />Unduh Template CSV Contoh</button></div>
        {importResult && (
          <div role="status" className={`mt-4 rounded-xl border p-3 ${importResult.invalid + importResult.unreachable + importResult.notFound > 0 ? "border-amber-200 bg-amber-50" : "border-emerald-200 bg-emerald-50"}`}>
            <h3 className="text-xs font-bold text-admin-text">Hasil Import Foto URL</h3>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
              {[
                { label: "Total", value: importResult.total },
                { label: "Diperbarui", value: importResult.updated },
                { label: "Cocok SKU Lama", value: importResult.matchedByLegacySku },
                { label: "Dilewati", value: importResult.skipped },
                { label: "Tidak Ditemukan", value: importResult.notFound },
                { label: "URL Tidak Valid", value: importResult.invalid },
                { label: "Gambar Tidak Terbuka", value: importResult.unreachable },
              ].map(({ label, value }) => <div key={label} className="min-w-0 rounded-lg bg-admin-surface/80 p-2"><p className="text-[11px] text-admin-text-muted">{label}</p><p className="mt-1 text-lg font-bold tabular-nums text-admin-text">{fmt(value)}</p></div>)}
            </div>
            <p className="mt-2 text-xs text-admin-text-muted">Cocok SKU lama merupakan bagian dari hasil pencocokan. Jalankan Cek Gambar Rusak kembali untuk memperbarui daftar.</p>
          </div>
        )}
        <div className="mt-5 flex items-start gap-2 rounded-xl bg-amber-50 p-3 sm:p-4 text-xs leading-relaxed text-amber-900"><AlertTriangle size={18} className="mt-0.5 shrink-0" /><div><h3 className="font-bold">Perhatian Regulasi Hak Cipta &amp; Ketahanan Aset Digital</h3><p className="mt-1">Gambar bersumber dari Google Images via SerpApi. Pastikan verifikasi lisensi dan hak penggunaan sebelum dipakai untuk materi komersial atau transaksi publik. URL hosting eksternal dapat berubah atau kedaluwarsa sewaktu-waktu; gambar pada panel audit memiliki fallback jika gagal dimuat.</p></div></div>
      </section>
    </div>
  );
}

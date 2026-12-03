"use client";

import {
  ChangeEvent,
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  ImagePlus,
  Pencil,
  Plus,
  Search,
  Trash2,
  UploadCloud,
  X,
  Package,
  Star,
  Wallet,
  RefreshCw,
  CheckCircle2,
  SlidersHorizontal,
  Save,
} from "lucide-react";
import Swal from "sweetalert2";
import Pagination from "@/components/admin/Pagination";
import ProductManagementNav from "@/components/admin/ProductManagementNav";
import ResetSearchButton from "@/components/admin/ResetSearchButton";
import {
  api,
  Category,
  Subcategory,
  Product,
  formatProductPrice,
  getProductDescription,
  slugify,
} from "@/lib/types";
import { prefixForCategory, rewriteSkuPrefix } from "@/lib/sku";

type ProductForm = {
  kategori_id: string;
  subkategori_id: string;
  kode_produk: string;
  nama_produk: string;
  slug: string;
  deskripsi: string;

  jenis_harga: "tetap" | "rentang";
  harga: string;
  stok: string;
  harga_min: string;
  harga_max: string;

  kalori: string;
  protein: string;
  karbohidrat: string;
  lemak: string;
  satuan: string;
  foto_url: string;
  tersedia: boolean;
};

type PhotoCandidate = {
  id: number;
  produk_id: number;
  image_url: string;
  thumbnail_url: string | null;
  judul: string | null;
  domain: string | null;
  relevansi: number;
  dipilih: boolean;
};

const empty: ProductForm = {
  kategori_id: "",
  subkategori_id: "",
  kode_produk: "",
  nama_produk: "",
  slug: "",
  deskripsi: "",

  jenis_harga: "tetap",
  harga: "",
  stok: "",
  harga_min: "",
  harga_max: "",

  kalori: "0",
  protein: "0",
  karbohidrat: "0",
  lemak: "0",
  satuan: "porsi",
  foto_url: "",
  tersedia: true,
};

const PAGE_SIZE = 10;

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [knownProductCodes, setKnownProductCodes] = useState<string[]>([]);
  const [totalProductCount, setTotalProductCount] = useState(0);
  const [filteredProductCount, setFilteredProductCount] = useState(0);
  const [availableCount, setAvailableCount] = useState(0);
  const [photoCount, setPhotoCount] = useState(0);
  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [form, setForm] = useState<ProductForm>(empty);

  const [editing, setEditing] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [subcategoryFilter, setSubcategoryFilter] = useState("all");
  const [page, setPage] = useState(1);

  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [moveKategori, setMoveKategori] = useState("");
  const [moveSubkategori, setMoveSubkategori] = useState("");
  const [moving, setMoving] = useState(false);

  const [brokenImageIds, setBrokenImageIds] = useState<Set<number>>(new Set());
  const [deduping, setDeduping] = useState(false);
  const [checkingImages, setCheckingImages] = useState(false);
  const [showBrokenOnly, setShowBrokenOnly] = useState(false);
  const [clearingPhotos, setClearingPhotos] = useState(false);

  // Modal ganti gambar
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [photoModalTab, setPhotoModalTab] = useState<"finder" | "manual">(
    "finder",
  );
  const [photoProducts, setPhotoProducts] = useState<Product[]>([]);
  const [photoCandidates, setPhotoCandidates] = useState<
    Record<number, PhotoCandidate[]>
  >({});
  const [photoLoading, setPhotoLoading] = useState(false);
  const [photoSearching, setPhotoSearching] = useState(false);
  const [photoMessage, setPhotoMessage] = useState("");
  const [manualUrls, setManualUrls] = useState<Record<number, string>>({});
  const [manualChecking, setManualChecking] = useState<Record<number, boolean>>(
    {},
  );
  const [photoQuota, setPhotoQuota] = useState<number | null>(null);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [failedPreviewUrl, setFailedPreviewUrl] = useState("");
  const statsNeedRefresh = useRef(true);

  const loadProducts = useCallback(
    async (
      requestedPage: number,
      search: string,
      category: string,
      subcategory: string,
      signal?: AbortSignal,
      refreshStats = false,
    ) => {
      setLoading(true);
      setError("");

      try {
        if (showBrokenOnly && brokenImageIds.size > 0) {
          const params = new URLSearchParams({
            admin: "1",
            ids: Array.from(brokenImageIds).join(","),
          });
          const result = await api<{ produk: Product[] }>(
            `/api/produk?${params}`,
            { signal, cache: "no-store" },
          );
          if (!Array.isArray(result.produk)) return;
          setProducts(result.produk);
          setFilteredProductCount(result.produk.length);
        } else {
          const params = new URLSearchParams({
            admin: "1",
            page: String(requestedPage),
            pageSize: String(PAGE_SIZE),
            q: search.trim(),
            kategori: category,
            subkategori: subcategory,
          });
          if (refreshStats) params.set("stats", "1");
          const result = await api<{
            produk: Product[];
            pagination: { total: number; page: number; totalPages: number };
            stats?: {
              totalProduk: number;
              produkAktif: number;
              totalFoto: number;
            };
          }>(`/api/produk?${params}`, { signal, cache: "no-store" });

          if (!Array.isArray(result.produk) || !result.pagination) return;
          setProducts(result.produk);
          setFilteredProductCount(result.pagination.total);
          if (result.stats) {
            setTotalProductCount(result.stats.totalProduk);
            setAvailableCount(result.stats.produkAktif);
            setPhotoCount(result.stats.totalFoto);
            statsNeedRefresh.current = false;
          }

          if (result.pagination.page !== requestedPage) {
            setPage(result.pagination.page);
          }
        }
      } catch (e) {
        if (signal?.aborted) return;
        setError((e as Error).message);
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [showBrokenOnly, brokenImageIds],
  );

  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(
      () => {
        void loadProducts(
          page,
          query,
          categoryFilter,
          subcategoryFilter,
          controller.signal,
          statsNeedRefresh.current,
        );
      },
      query.trim() ? 250 : 0,
    );

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [
    page,
    query,
    categoryFilter,
    subcategoryFilter,
    showBrokenOnly,
    loadProducts,
  ]);

  useEffect(() => {
    setSelectedIds(new Set());
  }, [page, query, categoryFilter, subcategoryFilter]);

  useEffect(() => {
    let active = true;

    Promise.all([
      api<{ kategori?: Category[] }>("/api/kategori"),
      api<{ subkategori?: Subcategory[] }>("/api/subkategori"),
      api<{ kodeProduk?: string[] }>("/api/produk?admin=1&codesOnly=1"),
    ])
      .then(([categoryResult, subcategoryResult, productCodeResult]) => {
        if (!active) return;
        setCategories(
          Array.isArray(categoryResult.kategori) ? categoryResult.kategori : [],
        );
        setSubcategories(
          Array.isArray(subcategoryResult.subkategori)
            ? subcategoryResult.subkategori
            : [],
        );
        setKnownProductCodes(
          Array.isArray(productCodeResult.kodeProduk)
            ? productCodeResult.kodeProduk
            : [],
        );
      })
      .catch((e: Error) => {
        if (active) setError(e.message);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("brokenImageIds");
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          setBrokenImageIds(new Set(arr.filter((v) => Number.isInteger(v))));
        }
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const action = new URLSearchParams(window.location.search).get("action");
    if (action === "tambah") {
      setEditing(null);
      setForm(empty);
      setError("");
      setMessage("");
      setFormOpen(true);
    }
    if (action === "tambah") {
      const url = new URL(window.location.href);
      url.searchParams.delete("action");
      window.history.replaceState({}, "", url);
    }
  }, []);

  useEffect(() => {
    if (!formOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !loading && !uploading) {
        setFormOpen(false);
        setEditing(null);
        setForm(empty);
        setError("");
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [formOpen, loading, uploading]);

  useEffect(() => {
    setFailedPreviewUrl("");
  }, [form.foto_url]);

  function startEdit(product?: Product) {
    setFormOpen(true);

    if (product) {
      setEditing(product.id);

      setForm({
        kategori_id: product.kategori_id ? String(product.kategori_id) : "",
        subkategori_id: product.subkategori_id
          ? String(product.subkategori_id)
          : "",
        kode_produk: product.kode_produk,
        nama_produk: product.nama_produk,
        slug: product.slug,
        deskripsi: getProductDescription(product.deskripsi),
        kalori: String(product.informasi_gizi.kalori),
        protein: String(product.informasi_gizi.protein),
        karbohidrat: String(product.informasi_gizi.karbohidrat),
        lemak: String(product.informasi_gizi.lemak),
        jenis_harga: product.jenis_harga ?? "tetap",
        harga: product.harga != null ? String(product.harga) : "",
        stok: product.stok == null ? "" : String(product.stok),
        harga_min: product.harga_min != null ? String(product.harga_min) : "",
        harga_max: product.harga_max != null ? String(product.harga_max) : "",
        satuan: product.satuan,
        foto_url: product.foto_url || "",
        tersedia: product.tersedia,
      });
    } else {
      setEditing(null);
      setForm(empty);
    }

    setError("");
    setMessage("");
  }

  function closeForm() {
    if (loading || uploading) return;
    setFormOpen(false);
    setEditing(null);
    setForm(empty);
    setError("");
  }

  function changeName(value: string) {
    setForm((current) => ({
      ...current,
      nama_produk: value,
      ...(editing
        ? {}
        : {
            slug: slugify(value),
            kode_produk:
              current.kode_produk || generateSku(value, current.kategori_id),
          }),
    }));
  }

  function generateSku(name: string, categoryId: string) {
    const category = categories.find((item) => String(item.id) === categoryId);
    const prefixes: Record<string, string> = {
      "Bahan Baku": "RAW",
      Peralatan: "EQ",
      Perawatan: "SRV",
      Perizinan: "LEG",
    };
    const prefix = category ? prefixes[category.nama_kategori] || "PRD" : "PRD";
    const words = name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    const nameCode = words
      .slice(0, 2)
      .map((word) => word.slice(0, 4))
      .join("-");
    const base = nameCode ? `${prefix}-${nameCode}` : prefix;

    let index = 1;
    let candidate = `${base}-${String(index).padStart(3, "0")}`;
    const used = new Set(knownProductCodes.map((code) => code.toUpperCase()));
    while (used.has(candidate)) {
      index += 1;
      candidate = `${base}-${String(index).padStart(3, "0")}`;
    }
    return candidate;
  }

  function changeCategory(value: string) {
    setForm((current) => {
      const category = categories.find((item) => String(item.id) === value);
      const used = new Set(
        knownProductCodes
          .filter((code) => code !== current.kode_produk)
          .map((code) => code.toLowerCase())
      );
      const hasKnownPrefix = /^(PRD|RAW|SNK|PKG|EQ|SRV|LEG)-/i.test(
        current.kode_produk
      );

      return {
        ...current,
        kategori_id: value,
        subkategori_id: "",
        kode_produk: editing
          ? hasKnownPrefix
            ? rewriteSkuPrefix(
                current.kode_produk,
                prefixForCategory(category?.nama_kategori),
                used
              )
            : current.kode_produk
          : hasKnownPrefix
            ? generateSku(current.nama_produk, value)
            : current.kode_produk || generateSku(current.nama_produk, value),
      };
    });
  }

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    const body = new FormData();
    body.append("file", file);

    setUploading(true);
    setError("");

    try {
      const result = await api<{ foto_url: string }>("/api/upload", {
        method: "POST",
        body,
      });

      setForm((current) => ({
        ...current,
        foto_url: result.foto_url,
      }));

      setMessage("Foto produk berhasil diunggah.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");

    const generatedKode =
      form.kode_produk.trim() ||
      generateSku(form.nama_produk, form.kategori_id);
    const generatedSlug = form.slug.trim() || slugify(form.nama_produk);

    const payload = {
      kategori_id: Number(form.kategori_id),
      subkategori_id: form.subkategori_id ? Number(form.subkategori_id) : null,

      kode_produk: generatedKode,
      nama_produk: form.nama_produk,
      slug: generatedSlug,
      deskripsi: form.deskripsi,
      informasi_gizi: {
        kalori: Number(form.kalori),
        protein: Number(form.protein),
        karbohidrat: Number(form.karbohidrat),
        lemak: Number(form.lemak),
      },
      stok: form.stok.trim() === "" ? null : Number(form.stok),
      jenis_harga: form.jenis_harga,
      harga:
        form.jenis_harga === "tetap" && form.harga.trim() !== ""
          ? Number(form.harga)
          : null,
      harga_min:
        form.jenis_harga === "rentang" && form.harga_min.trim() !== ""
          ? Number(form.harga_min)
          : null,
      harga_max:
        form.jenis_harga === "rentang" && form.harga_max.trim() !== ""
          ? Number(form.harga_max)
          : null,

      satuan: form.satuan,
      foto_url: form.foto_url || null,
      tersedia: form.tersedia,
    };

    try {
      await api(editing ? `/api/produk/${editing}` : "/api/produk", {
        method: editing ? "PUT" : "POST",
        body: JSON.stringify(payload),
      });

      await loadProducts(
        page,
        query,
        categoryFilter,
        subcategoryFilter,
        undefined,
        true,
      );
      setForm(empty);
      setEditing(null);
      setFormOpen(false);
      setMessage(
        editing
          ? "Produk berhasil diperbarui."
          : "Produk baru berhasil ditambahkan.",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function remove(id: number) {
    const confirmation = await Swal.fire({
      title: "Hapus produk?",
      text: "Riwayat pesanan tetap menyimpan snapshot item.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "var(--palette-admin-primary)",
      cancelButtonColor: "var(--palette-admin-text-muted)",
      confirmButtonText: "Ya, hapus",
      cancelButtonText: "Batal",
      reverseButtons: true,
    });

    if (!confirmation.isConfirmed) return;
    setError("");

    try {
      await api(`/api/produk/${id}`, { method: "DELETE" });
      await loadProducts(
        page,
        query,
        categoryFilter,
        subcategoryFilter,
        undefined,
        true,
      );
      setMessage("Produk berhasil dihapus.");
      await Swal.fire({
        title: "Produk berhasil dihapus",
        text: "Produk telah dihapus dari katalog.",
        icon: "success",
        confirmButtonColor: "var(--palette-admin-primary)",
      });
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function toggleSelect(id: number) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    setSelectedIds((prev) => {
      if (allVisibleSelected) return new Set();
      const next = new Set(prev);
      visibleProducts.forEach((p) => next.add(p.id));
      return next;
    });
  }

  async function handleMove() {
    if (moving || selectedCount === 0 || !moveKategori) return;
    const kategoriId = Number(moveKategori);
    const subkategoriId = moveSubkategori ? Number(moveSubkategori) : null;

    const targetLabel =
      moveSubcategories.find((s) => String(s.id) === moveSubkategori)
        ?.nama_subkategori ||
      categories.find((c) => String(c.id) === moveKategori)?.nama_kategori ||
      "";

    const confirmation = await Swal.fire({
      title: `Pindahkan ${selectedCount} produk?`,
      text: `Produk akan dipindahkan ke ${targetLabel || "kategori tujuan"}. Kode SKU akan disesuaikan dengan kategori tujuan.`,
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: "var(--palette-admin-primary)",
      cancelButtonColor: "var(--palette-admin-text-muted)",
      confirmButtonText: "Ya, pindahkan",
      cancelButtonText: "Batal",
      reverseButtons: true,
    });
    if (!confirmation.isConfirmed) return;

    setMoving(true);
    setError("");
    try {
      const res = await api<{ updated: number; skuUpdated: number }>(
        "/api/produk/move",
        {
          method: "POST",
          body: JSON.stringify({
            ids: Array.from(selectedIds),
            kategori_id: kategoriId,
            subkategori_id: subkategoriId,
          }),
        },
      );
      await loadProducts(
        page,
        query,
        categoryFilter,
        subcategoryFilter,
        undefined,
        true,
      );
      setSelectedIds(new Set());
      setMoveKategori("");
      setMoveSubkategori("");
      setMessage(
        `${res.updated} produk berhasil dipindahkan` +
          (res.skuUpdated ? `, ${res.skuUpdated} kode SKU disesuaikan.` : "."),
      );
      await Swal.fire({
        title: "Berhasil",
        text:
          `${res.updated} produk dipindahkan` +
          (res.skuUpdated ? `, ${res.skuUpdated} kode SKU disesuaikan.` : "."),
        icon: "success",
        confirmButtonColor: "var(--palette-admin-primary)",
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setMoving(false);
    }
  }

  function saveBrokenIds(next: Set<number>) {
    setBrokenImageIds(next);
    try {
      window.localStorage.setItem(
        "brokenImageIds",
        JSON.stringify(Array.from(next)),
      );
    } catch {
      // ignore
    }
  }

  async function handleDedupe() {
    if (deduping) return;
    setDeduping(true);
    setError("");
    try {
      const res = await api<{
        auto: { nama: string; keep: { id: number; kode_produk: string; nama_produk: string; harga: number | null; satuan: string }; duplicates: { id: number; kode_produk: string; nama_produk: string; harga: number | null; satuan: string }[] }[];
        confirm: { nama: string; products: { id: number; kode_produk: string; nama_produk: string; harga: number | null; satuan: string }[] }[];
        totalAuto: number;
        totalConfirm: number;
      }>("/api/produk/dedupe", { method: "GET" });

      if (res.auto.length === 0 && res.confirm.length === 0) {
        await Swal.fire({
          title: "Tidak ada duplikat",
          text: "Tidak ditemukan produk dengan nama+harga+satuan yang sama.",
          icon: "success",
          confirmButtonColor: "#A83D00",
        });
        return;
      }

      // Auto groups: hapus otomatis.
      if (res.auto.length > 0) {
        const confirmAuto = await Swal.fire({
          title: `${res.totalAuto} duplikat otomatis`,
          text: `Ditemukan ${res.auto.length} grup produk dengan nama, harga, dan satuan identik. Hapus duplikatnya (menyisakan 1 per grup)?`,
          icon: "warning",
          showCancelButton: true,
          confirmButtonColor: "#A83D00",
          cancelButtonColor: "#64748B",
          confirmButtonText: "Ya, hapus",
          cancelButtonText: "Lewati",
          reverseButtons: true,
        });
        if (confirmAuto.isConfirmed) {
          const r = await api<{ merged: number; deleted: number }>(
            "/api/produk/dedupe/resolve",
            { method: "POST", body: JSON.stringify({ auto: true }) }
          );
          await Swal.fire({
            title: "Selesai",
            text: `${r.deleted} duplikat dihapus, ${r.merged} grup digabung.`,
            icon: "success",
            confirmButtonColor: "#A83D00",
          });
        }
      }

      // Confirm groups: tanya per grup.
      for (const group of res.confirm) {
        const options: Record<string, string> = {};
        for (const p of group.products) {
          options[String(p.id)] = `${p.kode_produk} — ${p.nama_produk} — Rp ${p.harga ?? "?"} / ${p.satuan}`;
        }
        const pick = await Swal.fire({
          title: `Pilih yang benar: ${group.nama}`,
          text: "Beberapa produk sama nama tapi harga/satuan berbeda. Pilih yang akan dipertahankan; sisanya digabung ke sini.",
          input: "radio",
          inputOptions: options,
          inputValidator: (v) => (v ? undefined : "Pilih salah satu."),
          showCancelButton: true,
          confirmButtonColor: "#A83D00",
          cancelButtonColor: "#64748B",
          confirmButtonText: "Gabungkan",
          cancelButtonText: "Lewati grup ini",
          reverseButtons: true,
        });
        if (!pick.isConfirmed || !pick.value) continue;
        const keepId = Number(pick.value);
        const deleteIds = group.products
          .map((p) => p.id)
          .filter((id) => id !== keepId);
        if (deleteIds.length === 0) continue;
        const r = await api<{ merged: number; deleted: number }>(
          "/api/produk/dedupe/resolve",
          { method: "POST", body: JSON.stringify({ groups: [{ keep_id: keepId, delete_ids: deleteIds }] }) }
        );
        await Swal.fire({
          title: "Selesai",
          text: `${r.deleted} duplikat digabung ke ${group.products.find((p) => p.id === keepId)?.kode_produk}.`,
          icon: "success",
          confirmButtonColor: "#A83D00",
        });
      }

      await loadProducts(page, query, categoryFilter, subcategoryFilter, undefined, true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setDeduping(false);
    }
  }
  async function handleCheckImages() {
    if (checkingImages) return;
    setCheckingImages(true);
    setError("");
    try {
      const res = await api<{
        total: number;
        checked: number;
        broken: number[];
      }>("/api/produk/check-images", { method: "POST" });
      const set = new Set(res.broken);
      saveBrokenIds(set);
      await Swal.fire({
        title: "Pemeriksaan selesai",
        text: `${res.broken.length} dari ${res.total} produk memiliki gambar rusak/tidak tersedia.`,
        icon: res.broken.length > 0 ? "warning" : "success",
        confirmButtonColor: "var(--palette-admin-primary)",
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCheckingImages(false);
    }
  }

  async function handleClearSelectedPhotos() {
    if (clearingPhotos || selectedCount === 0) return;
    const confirmation = await Swal.fire({
      title: `Hapus foto ${selectedCount} produk?`,
      text: "Foto yang rusak akan dihapus agar bisa dicari ulang via Image Finder.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "var(--palette-admin-primary)",
      cancelButtonColor: "var(--palette-admin-text-muted)",
      confirmButtonText: "Ya, hapus foto",
      cancelButtonText: "Batal",
      reverseButtons: true,
    });
    if (!confirmation.isConfirmed) return;

    setClearingPhotos(true);
    setError("");
    try {
      const res = await api<{ updated: number }>("/api/produk/clear-photo", {
        method: "POST",
        body: JSON.stringify({ ids: Array.from(selectedIds) }),
      });
      // Remove cleared ids from broken set
      const nextBroken = new Set(brokenImageIds);
      selectedIds.forEach((id) => nextBroken.delete(id));
      saveBrokenIds(nextBroken);
      setShowBrokenOnly(false);
      await loadProducts(
        page,
        query,
        categoryFilter,
        subcategoryFilter,
        undefined,
        true,
      );
      setSelectedIds(new Set());
      setMessage(`${res.updated} foto produk berhasil dihapus.`);
      await Swal.fire({
        title: "Berhasil",
        text: `${res.updated} foto dihapus.`,
        icon: "success",
        confirmButtonColor: "var(--palette-admin-primary)",
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setClearingPhotos(false);
    }
  }

  async function openPhotoModal() {
    if (selectedCount === 0) return;
    setPhotoModalOpen(true);
    setPhotoModalTab("finder");
    setPhotoMessage("");
    setPhotoCandidates({});
    setManualUrls({});
    setPhotoLoading(true);
    setPhotoQuota(null);
    try {
      const params = new URLSearchParams({
        admin: "1",
        ids: Array.from(selectedIds).join(","),
      });
      const result = await api<{ produk: Product[] }>(`/api/produk?${params}`);
      if (Array.isArray(result.produk)) setPhotoProducts(result.produk);
      try {
        const q = await api<{
          totalSearchesLeft: number | null;
          planSearchesLeft: number | null;
        }>("/api/image-finder/quota");
        setPhotoQuota(q.totalSearchesLeft ?? q.planSearchesLeft ?? null);
      } catch {
        setPhotoQuota(null);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPhotoLoading(false);
    }
  }

  function closePhotoModal() {
    setPhotoModalOpen(false);
    setPhotoProducts([]);
    setPhotoCandidates({});
    setManualUrls({});
    setPhotoMessage("");
  }

  async function runPhotoSearch() {
    if (photoSearching || selectedIds.size === 0) return;
    setPhotoSearching(true);
    setPhotoMessage("");
    try {
      const res = await api<{
        processed: number;
        truncated?: boolean;
        results: { productId: number; status: string; error?: string }[];
      }>("/api/image-finder/search-batch", {
        method: "POST",
        body: JSON.stringify({
          productIds: Array.from(selectedIds),
          candidates: 5,
          force: true,
          autoSelect: false,
        }),
      });
      const params = new URLSearchParams({
        ids: Array.from(selectedIds).join(","),
      });
      const data = await api<{
        products: { id: number; kandidat: PhotoCandidate[] }[];
      }>(`/api/image-finder/products?${params}`);
      const map: Record<number, PhotoCandidate[]> = {};
      for (const p of data.products ?? []) {
        map[p.id] = p.kandidat ?? [];
      }
      setPhotoCandidates(map);
      if (res.truncated) {
        setPhotoMessage(
          `Kuota terbatas: diproses ${res.processed} produk, sisanya dilewati. Sisa kuota: ${Math.max(0, (photoQuota ?? 0) - (res.processed ?? 0))}.`,
        );
      } else {
        setPhotoMessage("Pencarian selesai. Pilih gambar untuk setiap produk.");
      }
      // refresh quota
      try {
        const q = await api<{
          totalSearchesLeft: number | null;
          planSearchesLeft: number | null;
        }>("/api/image-finder/quota?force=1");
        setPhotoQuota(q.totalSearchesLeft ?? q.planSearchesLeft ?? null);
      } catch {}
    } catch (e) {
      setPhotoMessage((e as Error).message);
    } finally {
      setPhotoSearching(false);
    }
  }

  async function searchOnePhoto(productId: number) {
    setPhotoSearching(true);
    setPhotoMessage("");
    try {
      await api("/api/image-finder/search-batch", {
        method: "POST",
        body: JSON.stringify({
          productIds: [productId],
          candidates: 5,
          force: true,
          autoSelect: false,
        }),
      });
      const params = new URLSearchParams({ ids: String(productId) });
      const data = await api<{
        products: { id: number; kandidat: PhotoCandidate[] }[];
      }>(`/api/image-finder/products?${params}`);
      const p = data.products?.[0];
      if (p) {
        setPhotoCandidates((prev) => ({
          ...prev,
          [productId]: p.kandidat ?? [],
        }));
      }
      setPhotoMessage("Pencarian selesai. Pilih gambar.");
      try {
        const q = await api<{
          totalSearchesLeft: number | null;
          planSearchesLeft: number | null;
        }>("/api/image-finder/quota?force=1");
        setPhotoQuota(q.totalSearchesLeft ?? q.planSearchesLeft ?? null);
      } catch {}
    } catch (e) {
      setPhotoMessage((e as Error).message);
    } finally {
      setPhotoSearching(false);
    }
  }

  async function applyCandidate(productId: number, candidateId: number) {
    try {
      await api("/api/image-finder/select", {
        method: "POST",
        body: JSON.stringify({ productId, candidateId }),
      });
      // Refresh kandidat + produk
      const params = new URLSearchParams({ ids: String(productId) });
      const data = await api<{
        products: {
          id: number;
          foto_url: string | null;
          kandidat: PhotoCandidate[];
        }[];
      }>(`/api/image-finder/products?${params}`);
      const p = data.products?.[0];
      if (p) {
        setPhotoCandidates((prev) => ({
          ...prev,
          [productId]: p.kandidat ?? prev[productId],
        }));
        setPhotoProducts((prev) =>
          prev.map((x) =>
            x.id === productId ? { ...x, foto_url: p.foto_url } : x,
          ),
        );
      }
      setBrokenImageIds((prev) => {
        const next = new Set(prev);
        next.delete(productId);
        try {
          window.localStorage.setItem(
            "brokenImageIds",
            JSON.stringify(Array.from(next)),
          );
        } catch {}
        return next;
      });
      await loadProducts(
        page,
        query,
        categoryFilter,
        subcategoryFilter,
        undefined,
        true,
      );
      setPhotoMessage("Gambar diterapkan.");
    } catch (e) {
      setPhotoMessage((e as Error).message);
    }
  }

  async function applyManualUrl(productId: number) {
    const url = (manualUrls[productId] || "").trim();
    if (!url) return;
    setManualChecking((prev) => ({ ...prev, [productId]: true }));
    setPhotoMessage("");
    try {
      const res = await api<{ updated: number }>("/api/produk/set-photo", {
        method: "POST",
        body: JSON.stringify({ ids: [productId], foto_url: url }),
      });
      if (res.updated > 0) {
        setPhotoProducts((prev) =>
          prev.map((x) => (x.id === productId ? { ...x, foto_url: url } : x)),
        );
        setManualUrls((prev) => ({ ...prev, [productId]: "" }));
        setBrokenImageIds((prev) => {
          const next = new Set(prev);
          next.delete(productId);
          try {
            window.localStorage.setItem(
              "brokenImageIds",
              JSON.stringify(Array.from(next)),
            );
          } catch {}
          return next;
        });
        await loadProducts(
          page,
          query,
          categoryFilter,
          subcategoryFilter,
          undefined,
          true,
        );
        setPhotoMessage("Foto berhasil diperbarui.");
      }
    } catch (e) {
      setPhotoMessage((e as Error).message);
    } finally {
      setManualChecking((prev) => ({ ...prev, [productId]: false }));
    }
  }

  const availableSubcategories = useMemo(
    () =>
      subcategories.filter(
        (item) => String(item.kategori_id) === form.kategori_id,
      ),
    [subcategories, form.kategori_id],
  );

  const filterSubcategories = useMemo(
    () =>
      categoryFilter === "all"
        ? subcategories
        : subcategories.filter(
            (item) => String(item.kategori_id) === categoryFilter,
          ),
    [subcategories, categoryFilter],
  );
  const visibleProducts = products;

  const moveSubcategories = useMemo(
    () =>
      moveKategori === ""
        ? []
        : subcategories.filter(
            (item) => String(item.kategori_id) === moveKategori,
          ),
    [subcategories, moveKategori],
  );

  const allVisibleSelected =
    visibleProducts.length > 0 &&
    visibleProducts.every((p) => selectedIds.has(p.id));

  const selectedCount = selectedIds.size;

  const stats = [
    {
      title: "TOTAL KATALOG AKTIF",
      value: `${totalProductCount} Produk`,
      description: `${totalProductCount} produk terdaftar`,
      icon: Package,
      color: "text-admin-tertiary",
      background: "bg-admin-tertiary-soft",
    },
    {
      title: "PRODUK TERSEDIA",
      value: `${availableCount} Item`,
      description: "Produk aktif di katalog",
      icon: CheckCircle2,
      color: "text-emerald-700",
      background: "bg-emerald-50",
    },
    {
      title: "STRUKTUR KATEGORI",
      value: `${(categories ?? []).length} Kategori`,
      description: "Kelompok produk terdaftar",
      icon: Star,
      color: "text-admin-tertiary",
      background: "bg-admin-tertiary-soft",
    },
    {
      title: "FOTO PRODUK",
      value: `${photoCount} Foto`,
      description: "Produk dengan gambar",
      icon: Wallet,
      color: "text-admin-primary",
      background: "bg-admin-primary-soft",
    },
  ];

  return (
    <div className="min-h-screen space-y-5 bg-admin-neutral p-4 sm:p-6 lg:p-8">
      {photoModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-admin-surface p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-admin-text">
                Ganti gambar ({selectedCount} produk)
              </h2>
              <button
                type="button"
                onClick={closePhotoModal}
                className="rounded-md p-1 text-admin-text-muted hover:bg-admin-neutral-muted"
                aria-label="Tutup"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mb-4 flex gap-2 border-b border-admin-border">
              <button
                type="button"
                onClick={() => setPhotoModalTab("finder")}
                className={`px-3 py-2 text-xs font-bold ${photoModalTab === "finder" ? "border-b-2 border-admin-tertiary text-admin-tertiary" : "text-admin-text-muted"}`}
              >
                Cari gambar (Image Finder)
              </button>
              <button
                type="button"
                onClick={() => setPhotoModalTab("manual")}
                className={`px-3 py-2 text-xs font-bold ${photoModalTab === "manual" ? "border-b-2 border-admin-tertiary text-admin-tertiary" : "text-admin-text-muted"}`}
              >
                Tempel URL
              </button>
            </div>

            {photoMessage && (
              <p className="mb-3 rounded-md bg-admin-neutral-muted px-3 py-2 text-xs text-admin-text">
                {photoMessage}
              </p>
            )}

            {photoLoading ? (
              <p className="py-6 text-center text-sm text-admin-text-muted">
                Memuat produk...
              </p>
            ) : photoModalTab === "finder" ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void runPhotoSearch()}
                    disabled={photoSearching}
                    className="flex items-center gap-2 rounded-md bg-admin-primary px-4 py-2 text-xs font-bold text-white transition hover:bg-admin-primary-hover disabled:opacity-50"
                  >
                    {photoSearching
                      ? "Mencari..."
                      : "Cari gambar untuk terpilih"}
                  </button>
                  {photoQuota !== null && (
                    <span className="text-xs text-admin-text-muted">
                      Sisa kuota SerpApi: <b>{photoQuota}</b>
                    </span>
                  )}
                </div>
                {photoProducts.map((product) => (
                  <div
                    key={product.id}
                    className="rounded-md border border-admin-border p-3"
                  >
                    <div className="mb-2 flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md bg-admin-primary-soft">
                        {product.foto_url ? (
                          <img
                            src={product.foto_url}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <ImagePlus size={16} className="text-admin-tertiary" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-admin-text">
                          {product.nama_produk}
                        </p>
                        <p className="text-[10px] text-admin-text-muted">
                          {product.kode_produk}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void searchOnePhoto(product.id)}
                        disabled={photoSearching}
                        className="ml-auto rounded-md border border-admin-border bg-admin-surface px-2 py-1 text-[10px] font-bold text-admin-text transition hover:bg-admin-neutral-muted disabled:opacity-50"
                      >
                        Cari
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {(photoCandidates[product.id] ?? []).map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => void applyCandidate(product.id, c.id)}
                          className={`relative h-20 w-20 overflow-hidden rounded-md border-2 ${c.dipilih ? "border-admin-tertiary" : "border-admin-border"} transition hover:border-admin-tertiary`}
                          title={c.judul ?? c.domain ?? ""}
                        >
                          <img
                            src={c.thumbnail_url || c.image_url}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        </button>
                      ))}
                      {(photoCandidates[product.id] ?? []).length === 0 && (
                        <p className="text-[11px] text-admin-text-muted">
                          Belum ada kandidat. Klik "Cari gambar".
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                {photoProducts.map((product) => (
                  <div
                    key={product.id}
                    className="flex flex-col gap-2 rounded-md border border-admin-border p-3 sm:flex-row sm:items-center"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md bg-admin-primary-soft">
                      {product.foto_url ? (
                        <img
                          src={product.foto_url}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <ImagePlus size={16} className="text-admin-tertiary" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-admin-text">
                        {product.nama_produk}
                      </p>
                      <p className="text-[10px] text-admin-text-muted">
                        {product.kode_produk}
                      </p>
                    </div>
                    <input
                      type="url"
                      value={manualUrls[product.id] ?? ""}
                      onChange={(e) =>
                        setManualUrls((prev) => ({
                          ...prev,
                          [product.id]: e.target.value,
                        }))
                      }
                      placeholder="https://... (URL gambar)"
                      className="w-full rounded-md border border-admin-border bg-admin-neutral-muted px-3 py-2 text-xs text-admin-text outline-none sm:w-64"
                    />
                    <button
                      type="button"
                      onClick={() => void applyManualUrl(product.id)}
                      disabled={
                        manualChecking[product.id] ||
                        !(manualUrls[product.id] || "").trim()
                      }
                      className="rounded-md bg-admin-primary px-3 py-2 text-xs font-bold text-white transition hover:bg-admin-primary-hover disabled:opacity-50"
                    >
                      {manualChecking[product.id] ? "Mengecek..." : "Terapkan"}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* HEADER */}
      <section className="space-y-5">
        <div className="flex flex-col justify-between gap-5 xl:flex-row xl:items-center">
          {/*
<div className="max-w-2xl">
  <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-admin-tertiary">
    <SlidersHorizontal size={14} />
    Operational Command & Data Hub
  </p>

  <h1 className="mt-2 text-2xl font-bold leading-tight tracking-tight text-admin-text sm:text-3xl">
    Kelola Produk <span className="mx-1 text-admin-text-muted">|</span> Manajemen Produk
  </h1>

  <p className="mt-2 max-w-xl text-sm leading-relaxed text-admin-text-muted">
    Kelola SKU, kategori, harga, dan ketersediaan produk katalog.
  </p>
</div>
*/}

          {/* TAB NAVIGATION
          <div className="flex w-full rounded-xl bg-admin-primary-soft p-1.5 xl:w-[340px]">
            <div className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-admin-surface px-3 py-3 text-admin-text shadow-sm">
              <Package size={17} className="shrink-0 text-admin-tertiary" />
              <span className="text-center text-[11px] font-bold">
                Manajemen Produk (CRUD)
              </span>
              <span className="rounded-full bg-admin-tertiary-soft px-2 py-1 text-[9px] font-bold text-admin-tertiary">
                {products.length}
              </span>
            </div>

            <a
              href="/admin/dashboard/pengaturan"
              className="flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-3 text-admin-text-muted transition hover:bg-admin-surface/70"
            >
              <MessageSquare size={16} />
              <span className="text-center text-[11px] font-semibold">
                Pengaturan WhatsApp & Brand
              </span>
            </a>
          </div>
          */}
        </div>
      </section>

      <ProductManagementNav
        active="products"
        productCount={totalProductCount}
      />

      {/* SUMMARY CARDS */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((item) => {
          const Icon = item.icon;

          return (
            <div
              key={item.title}
              className="flex min-h-[112px] items-center justify-between gap-3 rounded-2xl border border-admin-border bg-admin-surface p-4 shadow-sm sm:p-5"
            >
              <div className="min-w-0">
                <p className="text-[10px] font-bold tracking-wide text-admin-text-muted">
                  {item.title}
                </p>

                <h2 className="mt-2 text-2xl font-extrabold text-admin-text">
                  {item.value}
                </h2>

                <p className="mt-1 text-[10px] text-admin-text-muted">
                  {item.description}
                </p>
              </div>

              <div
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${item.background} ${item.color}`}
              >
                <Icon size={21} />
              </div>
            </div>
          );
        })}
      </section>

      {/* ALERTS */}
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {message && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700"
        >
          <CheckCircle2 size={17} />
          {message}
        </div>
      )}

      {/* MAIN TWO-COLUMN LAYOUT */}
      <section className="grid grid-cols-1 items-start gap-5">
        {/* PRODUCT LIST */}
        <div className="min-w-0 rounded-2xl border border-admin-border bg-admin-surface p-4 shadow-sm sm:p-5">
          {/* FILTERS */}
          <div className="mb-5 flex flex-col gap-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="flex flex-1 items-center gap-2 rounded-lg border border-admin-border bg-admin-surface px-3">
                <Search size={16} className="shrink-0 text-admin-text-muted" />

                <input
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Cari nama produk atau SKU..."
                  className="w-full bg-transparent py-3 text-xs text-admin-text outline-none placeholder:text-admin-text-muted"
                />

              </div>

              <select
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setSubcategoryFilter("all");
                  setPage(1);
                }}
                className="rounded-lg border border-admin-border bg-admin-surface px-3 py-3 text-xs text-admin-text outline-none"
                aria-label="Filter kategori"
              >
                <option value="all">Semua Kategori</option>
                {categories.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.nama_kategori}
                  </option>
                ))}
              </select>
              <select
                value={subcategoryFilter}
                onChange={(e) => {
                  setSubcategoryFilter(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-admin-border bg-admin-surface px-3 py-3 text-xs text-admin-text outline-none"
                aria-label="Filter subkategori"
              >
                <option value="all">Semua Subkategori</option>
                {filterSubcategories.map((item) => (
                  <option key={item.id} value={String(item.id)}>
                    {item.nama_subkategori}
                  </option>
                ))}
              </select>
              <ResetSearchButton
                onReset={() => {
                  setQuery("");
                  setCategoryFilter("all");
                  setSubcategoryFilter("all");
                  setShowBrokenOnly(false);
                  setPage(1);
                }}
                disabled={
                  loading ||
                  (!query.trim() &&
                    categoryFilter === "all" &&
                    subcategoryFilter === "all" &&
                    !showBrokenOnly)
                }
                className="self-end sm:self-auto"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-admin-text-muted">
                Daftar SKU dan produk katalog
              </p>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleDedupe()}
                  disabled={deduping}
                  className="flex items-center gap-2 rounded-md border border-[#E5EAF3] bg-white px-3 py-2 text-xs font-bold text-[#172B4D] transition hover:bg-[#F8FAFD] disabled:opacity-50"
                >
                  {deduping ? "Mencari..." : "Cari Duplikat"}
                </button>
                <button
                  type="button"
                  onClick={() => void handleCheckImages()}
                  disabled={checkingImages}
                  className="flex items-center gap-2 rounded-lg border border-admin-border bg-admin-surface px-3 py-2 text-xs font-bold text-admin-text transition hover:bg-admin-neutral-muted disabled:opacity-50"
                >
                  {checkingImages ? "Mengecek..." : "Cek gambar rusak"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowBrokenOnly((v) => !v)}
                  disabled={brokenImageIds.size === 0}
                  className={`flex items-center gap-2 rounded-md px-3 py-2 text-xs font-bold transition disabled:opacity-50 ${
                    showBrokenOnly
                      ? "bg-red-600 text-white hover:bg-red-700"
                      : "border border-admin-border bg-admin-surface text-admin-text hover:bg-admin-neutral-muted"
                  }`}
                >
                  {showBrokenOnly
                    ? "Tampilkan semua"
                    : `Gambar rusak (${brokenImageIds.size})`}
                </button>
                <button
                  type="button"
                  onClick={() => startEdit()}
                  className="flex items-center gap-2 rounded-lg bg-admin-primary px-4 py-2.5 text-xs font-bold text-white transition hover:bg-admin-primary-hover"
                >
                  <Plus size={15} />
                  Tambah SKU
                </button>
              </div>
            </div>
          </div>

          {/* TOOLBAR PINDAH */}
          {selectedCount > 0 && (
            <div className="mb-3 flex flex-wrap items-center gap-2 rounded-md border border-admin-border bg-admin-neutral-muted p-3">
              <span className="text-xs font-bold text-admin-text">
                {selectedCount} produk terpilih
              </span>
              <select
                value={moveKategori}
                onChange={(e) => {
                  setMoveKategori(e.target.value);
                  setMoveSubkategori("");
                }}
                className="rounded-md border border-admin-border bg-admin-surface px-3 py-2 text-xs text-admin-text outline-none"
                aria-label="Kategori tujuan"
              >
                <option value="">Pilih kategori tujuan</option>
                {categories.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.nama_kategori}
                  </option>
                ))}
              </select>
              <select
                value={moveSubkategori}
                onChange={(e) => {
                  const v = e.target.value;
                  setMoveSubkategori(v);
                  if (v) {
                    const sub = subcategories.find((s) => String(s.id) === v);
                    if (sub) setMoveKategori(String(sub.kategori_id));
                  }
                }}
                disabled={!moveKategori}
                className="rounded-md border border-admin-border bg-admin-surface px-3 py-2 text-xs text-admin-text outline-none disabled:opacity-50"
                aria-label="Subkategori tujuan"
              >
                <option value="">Tanpa subkategori</option>
                {moveSubcategories.map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.nama_subkategori}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void handleMove()}
                disabled={moving || !moveKategori}
                className="flex items-center gap-2 rounded-md bg-admin-primary px-4 py-2 text-xs font-bold text-white transition hover:bg-admin-primary-hover disabled:opacity-50"
              >
                {moving ? "Memindahkan..." : "Pindahkan"}
              </button>
              <button
                type="button"
                onClick={() => void openPhotoModal()}
                className="flex items-center gap-2 rounded-md border border-admin-border bg-admin-surface px-3 py-2 text-xs font-bold text-admin-text transition hover:bg-admin-neutral-muted"
              >
                Ganti gambar terpilih
              </button>
              <button
                type="button"
                onClick={() => void handleClearSelectedPhotos()}
                disabled={clearingPhotos}
                className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
              >
                {clearingPhotos ? "Menghapus..." : "Hapus foto terpilih"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedIds(new Set());
                  setMoveKategori("");
                  setMoveSubkategori("");
                }}
                className="rounded-md px-3 py-2 text-xs font-bold text-admin-text-muted hover:bg-admin-surface"
              >
                Batal
              </button>
            </div>
          )}

          {/* TABLE */}
          <div className="w-full overflow-x-auto rounded-md">
            <table className="w-full min-w-[1050px] border-collapse text-left">
              <thead>
                <tr className="bg-admin-neutral-muted text-[10px] font-bold uppercase tracking-wide text-admin-text-muted">
                  <th className="w-10 px-3 py-3 text-center">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAll}
                      aria-label="Pilih semua produk di halaman ini"
                    />
                  </th>
                  <th className="px-3 py-3">Foto, Produk & SKU</th>
                  <th className="px-3 py-3">Kategori</th>
                  <th className="px-3 py-3">Subkategori</th>
                  <th className="px-3 py-3">Jenis Harga</th>
                  <th className="px-3 py-3">Rincian Harga</th>
                  <th className="px-3 py-3">Satuan Produk</th>
                  <th className="px-3 py-3 text-center">Aksi</th>
                </tr>
              </thead>

              <tbody>
                {visibleProducts.map((product) => (
                  <tr
                    key={product.id}
                    className="border-b border-admin-border-soft align-middle transition hover:bg-admin-neutral-muted"
                  >
                    <td className="px-3 py-4 text-center">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(product.id)}
                        onChange={() => toggleSelect(product.id)}
                        aria-label={`Pilih ${product.nama_produk}`}
                      />
                    </td>
                    {/* FOTO, NAMA, SKU */}
                    <td className="min-w-[270px] px-3 py-5">
                      <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-admin-neutral text-admin-text-muted">
                          {product.foto_url ? (
                            <img
                              src={product.foto_url}
                              alt={product.nama_produk}
                              className="h-full w-full object-cover"
                              onError={(e) => {
                                const img = e.currentTarget as HTMLImageElement;
                                setBrokenImageIds((prev) => {
                                  const next = new Set(prev);
                                  next.add(product.id);
                                  return next;
                                });
                                img.src =
                                  "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='44' height='44'%3E%3Crect width='100%25' height='100%25' fill='%23fee2e2'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%23b91c1c' font-size='8'%3Erusak%3C/text%3E%3C/svg%3E";
                                img.onerror = null;
                              }}
                            />
                          ) : (
                            <ImagePlus size={18} />
                          )}
                        </div>

                        <div className="min-w-0">
                          <p className="max-w-[190px] whitespace-normal text-xs font-bold text-admin-text">
                            {product.nama_produk}
                          </p>

                          <p className="mt-1 text-[9px] font-semibold tracking-wide text-admin-text-muted">
                            SKU: {product.kode_produk}
                          </p>
                        </div>
                      </div>
                    </td>

                    {/* KATEGORI */}
                    <td className="min-w-[160px] px-3 py-5">
                      <span className="inline-block max-w-[190px] rounded-md bg-admin-tertiary-soft px-2.5 py-1.5 text-[10px] font-medium text-admin-tertiary">
                        {product.kategori?.nama_kategori || "Tanpa kategori"}
                      </span>
                    </td>

                    {/* SUBKATEGORI */}
                    <td className="min-w-[140px] px-3 py-5">
                      <span className="inline-block max-w-[170px] rounded-md bg-admin-tertiary-soft px-2.5 py-1.5 text-[10px] font-medium text-admin-tertiary">
                        {product.subkategori?.nama_subkategori || "—"}
                      </span>
                    </td>

                    {/* JENIS HARGA */}
                    <td className="min-w-[130px] px-3 py-5">
                      <span
                        className={`inline-block whitespace-nowrap rounded-md px-2 py-1 text-[9px] font-bold ${
                          product.jenis_harga === "rentang"
                            ? "bg-admin-tertiary-soft text-admin-tertiary"
                            : "bg-admin-tertiary-soft text-admin-tertiary"
                        }`}
                      >
                        {product.jenis_harga === "rentang"
                          ? "Harga Rentang"
                          : "Harga Tetap"}
                      </span>
                    </td>

                    {/* RINCIAN HARGA */}
                    <td className="min-w-[180px] px-3 py-4 text-[11px] font-bold text-admin-text">
                      {formatProductPrice(product)}
                    </td>

                    {/* SATUAN */}
                    <td className="min-w-[110px] px-3 py-4 text-[10px] text-admin-text">
                      {product.satuan || "—"}
                    </td>

                    {/* DESKRIPSI */}
                    <td className="hidden min-w-[260px] max-w-[300px] px-3 py-4">
                      <p className="whitespace-normal break-words text-[10px] leading-5 text-admin-text-muted">
                        {getProductDescription(product.deskripsi) ||
                          "Belum ada deskripsi"}
                      </p>
                    </td>

                    {/* SLUG */}
                    <td className="hidden min-w-[160px] max-w-[190px] px-3 py-4">
                      <p className="break-all text-[10px] text-admin-text-muted">
                        {product.slug || "—"}
                      </p>
                    </td>

                    {/* STATUS */}
                    <td className="hidden min-w-[110px] px-3 py-4 text-center">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[9px] font-bold ${
                          product.tersedia
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-admin-neutral text-admin-text-muted"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            product.tersedia ? "bg-emerald-500" : "bg-admin-text-muted"
                          }`}
                        />
                        {product.tersedia ? "Aktif" : "Nonaktif"}
                      </span>
                    </td>

                    {/* AKSI */}
                    <td className="min-w-[100px] px-3 py-4">
                      <div className="flex justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(product)}
                          aria-label={`Edit ${product.nama_produk}`}
                          className="rounded-md p-2 text-admin-text-muted hover:bg-admin-tertiary-soft hover:text-admin-tertiary"
                        >
                          <Pencil size={14} />
                        </button>

                        <button
                          type="button"
                          onClick={() => remove(product.id)}
                          aria-label={`Hapus ${product.nama_produk}`}
                          className="rounded-md p-2 text-admin-text-muted hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}

                {visibleProducts.length === 0 && (
                  <tr>
                    <td
                      colSpan={8}
                      className="px-4 py-12 text-center text-xs text-admin-text-muted"
                    >
                      Produk tidak ditemukan.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <Pagination
            currentPage={page}
            pageSize={PAGE_SIZE}
            totalItems={filteredProductCount}
            itemsOnPage={visibleProducts.length}
            itemLabel="produk terdaftar"
            isLoading={loading}
            onPageChange={setPage}
            className="mt-5 border-t border-admin-border-soft pt-4"
          />
        </div>

        {/* PRODUCT FORM */}
        {formOpen &&
          createPortal(
            <div
              className="admin-area fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-admin-primary/45 p-3 backdrop-blur-[1px] sm:p-6"
              role="dialog"
              aria-modal="true"
              aria-label={editing ? "Edit produk" : "Tambah produk"}
            >
              <button
                type="button"
                aria-label="Tutup form produk"
                className="absolute inset-0 cursor-default"
                onClick={closeForm}
              />
              <div className="relative my-auto max-h-[calc(100vh-1.5rem)] w-full max-w-[680px] overflow-y-auto rounded-xl border border-admin-border bg-admin-surface p-5 shadow-2xl sm:max-h-[calc(100vh-3rem)] sm:p-6">
                <div className="mb-5 flex items-start justify-between gap-3">
                  <div>
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <span className="rounded-sm bg-admin-primary px-2 py-1 text-[9px] font-bold text-white">
                        {editing ? "EDIT PRODUK" : "TAMBAH BARU"}
                      </span>

                      <span className="text-[9px] font-bold tracking-wide text-admin-text-muted">
                        AUTO-GEN SKU
                      </span>
                    </div>

                    <h2 className="text-lg font-semibold text-admin-text">
                      {editing ? "Form Edit Produk" : "Form Input Produk Baru"}
                    </h2>

                    <p className="mt-1 text-[11px] text-admin-text-muted">
                      Lengkapi informasi produk komersial.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={closeForm}
                    title="Tutup form"
                    className="rounded-md p-2 text-admin-text-muted hover:bg-admin-primary-soft hover:text-admin-tertiary"
                  >
                    <X size={18} />
                  </button>
                </div>

                <form onSubmit={submit} className="space-y-4">
                  {/* PHOTO */}
                  <div>
                    <label className="mb-2 block text-xs font-bold text-admin-text">
                      Foto Produk Komersial
                    </label>

                    <div className="space-y-3 rounded-lg bg-admin-primary-soft p-3">
                      {form.foto_url ? (
                        <div className="relative">
                          {failedPreviewUrl === form.foto_url ? (
                            <div
                              role="alert"
                              className="flex h-36 flex-col items-center justify-center rounded-md bg-admin-surface px-4 text-center text-xs text-amber-800"
                            >
                              <ImagePlus
                                size={22}
                                className="mb-2 text-amber-600"
                              />
                              Link ini tidak menampilkan file gambar langsung
                              atau situs sumber menolak akses. Gunakan URL
                              gambar publik langsung, atau unggah file.
                            </div>
                          ) : (
                            <img
                              src={form.foto_url}
                              alt="Preview produk"
                              onError={() => setFailedPreviewUrl(form.foto_url)}
                              className="h-36 w-full rounded-md object-contain"
                            />
                          )}

                          <button
                            type="button"
                            onClick={() => setForm({ ...form, foto_url: "" })}
                            className="absolute right-2 top-2 rounded-md bg-admin-surface p-2 text-red-600 shadow"
                            aria-label="Hapus foto"
                          >
                            <X size={15} />
                          </button>
                        </div>
                      ) : (
                        <div className="flex min-h-[76px] flex-col items-center justify-center rounded-lg text-center text-admin-text-muted">
                          <ImagePlus
                            size={22}
                            className="mb-2 text-admin-tertiary"
                          />
                          <span className="text-xs">Belum ada foto produk</span>
                        </div>
                      )}

                      <div>
                        <label
                          htmlFor="product-image-url"
                          className="mb-1 block text-[11px] font-bold text-admin-text"
                        >
                          Link gambar (opsional)
                        </label>
                        <input
                          id="product-image-url"
                          type="text"
                          inputMode="url"
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          value={form.foto_url}
                          onChange={(event) =>
                            setForm({ ...form, foto_url: event.target.value })
                          }
                          placeholder="https://contoh.com/foto-produk.jpg"
                          className="w-full rounded-md border border-admin-border bg-admin-surface px-3 py-2 text-xs text-admin-text outline-none focus:border-admin-tertiary"
                        />
                        <p className="mt-1 text-[10px] text-admin-text-muted">
                          Tempel URL gambar, atau unggah file. Mengunggah file
                          akan mengganti link ini.
                        </p>
                      </div>

                      <label className="flex min-h-[76px] cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-admin-border bg-admin-surface/70 text-center transition hover:bg-admin-surface">
                        <span className="mb-1 flex items-center gap-2 text-xs font-bold text-admin-text">
                          {uploading ? (
                            <RefreshCw size={16} className="animate-spin" />
                          ) : (
                            <UploadCloud size={17} />
                          )}
                          {uploading
                            ? "Mengunggah foto..."
                            : "Pilih file gambar"}
                        </span>
                        <span className="text-[10px] text-admin-text-muted">
                          JPG, PNG, WebP atau AVIF, maksimal 5 MB
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/avif"
                          className="hidden"
                          disabled={uploading}
                          onChange={upload}
                        />
                      </label>
                    </div>
                  </div>

                  {/* NAME */}
                  <div>
                    <label className="mb-2 block text-xs font-bold text-admin-text">
                      Nama Produk / Layanan{" "}
                      <span className="text-red-500">*</span>
                    </label>

                    <input
                      required
                      value={form.nama_produk}
                      onChange={(e) => changeName(e.target.value)}
                      placeholder="Contoh: Spiral Dough Mixer 30L"
                      className="w-full rounded-md border border-admin-border bg-admin-neutral-muted px-3 py-3 text-xs text-admin-text outline-none focus:border-admin-tertiary focus:bg-admin-surface"
                    />
                  </div>

                  {/* SKU */}
                  <div>
                    <label className="mb-2 block text-xs font-bold text-admin-text">
                      Kode SKU
                    </label>

                    <input
                      value={form.kode_produk}
                      onChange={(e) =>
                        setForm({ ...form, kode_produk: e.target.value })
                      }
                      placeholder="Contoh: EQ-MIX-0030"
                      className="w-full rounded-md border border-admin-border bg-admin-neutral-muted px-3 py-3 text-xs text-admin-text outline-none focus:border-admin-tertiary focus:bg-admin-surface"
                    />
                  </div>

                  {/* CATEGORY & SUBCATEGORY */}
                  <div className="grid grid-cols-2 gap-3">
                    {/* CATEGORY */}
                    <div className="min-w-0">
                      <label className="mb-2 block text-xs font-bold text-admin-text">
                        Kategori <span className="text-red-500">*</span>
                      </label>

                      <select
                        required
                        value={form.kategori_id}
                        onChange={(e) => changeCategory(e.target.value)}
                        className="w-full rounded-md border border-admin-border bg-admin-neutral-muted px-2 py-3 text-[11px] text-admin-text outline-none focus:border-admin-tertiary"
                      >
                        <option value="">Pilih kategori</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.nama_kategori}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* SUBCATEGORY */}
                    <div className="min-w-0">
                      <label className="mb-2 block text-xs font-bold text-admin-text">
                        Subkategori
                      </label>

                      <select
                        value={form.subkategori_id}
                        onChange={(e) =>
                          setForm((current) => ({
                            ...current,
                            subkategori_id: e.target.value,
                          }))
                        }
                        disabled={
                          !form.kategori_id ||
                          availableSubcategories.length === 0
                        }
                        className="w-full rounded-md border border-admin-border bg-admin-neutral-muted px-2 py-3 text-[11px] text-admin-text outline-none focus:border-admin-tertiary disabled:cursor-not-allowed disabled:bg-admin-neutral disabled:text-admin-text-muted"
                      >
                        <option value="">
                          {!form.kategori_id
                            ? "Pilih kategori dahulu"
                            : availableSubcategories.length === 0
                              ? "Belum ada subkategori"
                              : "Tanpa subkategori"}
                        </option>

                        {availableSubcategories.map((item) => (
                          <option key={item.id} value={String(item.id)}>
                            {item.nama_subkategori}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* PRICE */}
                  <div className="space-y-3">
                    <div>
                      <label className="mb-2 block text-xs font-bold text-admin-text">
                        Jenis Harga
                      </label>

                      <select
                        value={form.jenis_harga}
                        onChange={(e) =>
                          setForm((current) => ({
                            ...current,
                            jenis_harga: e.target
                              .value as ProductForm["jenis_harga"],
                            harga: "",
                            harga_min: "",
                            harga_max: "",
                          }))
                        }
                        className="w-full rounded-md border border-admin-border bg-admin-neutral-muted px-3 py-3 text-xs text-admin-text outline-none focus:border-admin-tertiary"
                      >
                        <option value="tetap">Harga Tetap</option>
                        <option value="rentang">Harga Rentang</option>
                      </select>
                    </div>

                    {form.jenis_harga === "tetap" ? (
                      <div>
                        <label className="mb-2 block text-xs font-bold text-admin-text">
                          Harga Tetap (IDR)
                        </label>

                        <input
                          required
                          type="number"
                          min="1"
                          step="0.01"
                          value={form.harga}
                          onChange={(e) =>
                            setForm((current) => ({
                              ...current,
                              harga: e.target.value,
                            }))
                          }
                          placeholder="25000000"
                          className="w-full rounded-md border border-admin-border bg-admin-neutral-muted px-3 py-3 text-xs text-admin-text outline-none focus:border-admin-tertiary"
                        />
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="mb-2 block text-xs font-bold text-admin-text">
                            Harga Minimal (IDR)
                          </label>

                          <input
                            required
                            type="number"
                            min="1"
                            step="0.01"
                            value={form.harga_min}
                            onChange={(e) =>
                              setForm((current) => ({
                                ...current,
                                harga_min: e.target.value,
                              }))
                            }
                            placeholder="1000000"
                            className="w-full min-w-0 rounded-md border border-admin-border bg-admin-neutral-muted px-3 py-3 text-xs text-admin-text outline-none focus:border-admin-tertiary"
                          />
                        </div>

                        <div>
                          <label className="mb-2 block text-xs font-bold text-admin-text">
                            Harga Maksimal (IDR)
                          </label>

                          <input
                            required
                            type="number"
                            min="1"
                            step="0.01"
                            value={form.harga_max}
                            onChange={(e) =>
                              setForm((current) => ({
                                ...current,
                                harga_max: e.target.value,
                              }))
                            }
                            placeholder="1500000"
                            className="w-full min-w-0 rounded-md border border-admin-border bg-admin-neutral-muted px-3 py-3 text-xs text-admin-text outline-none focus:border-admin-tertiary"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* UNIT */}
                  <div>
                    <label className="mb-2 block text-xs font-bold text-admin-text">
                      Satuan Produk
                    </label>

                    <input
                      required
                      value={form.satuan}
                      onChange={(e) =>
                        setForm({ ...form, satuan: e.target.value })
                      }
                      placeholder="Unit / Kg / Porsi"
                      className="w-full rounded-md border border-admin-border bg-admin-neutral-muted px-3 py-3 text-xs text-admin-text outline-none focus:border-admin-tertiary"
                    />
                  </div>

                  {/* STOCK */}
                  <div>
                    <label className="mb-2 block text-xs font-bold text-admin-text">
                      Stok (opsional)
                    </label>

                    <input
                      type="number"
                      min="0"
                      max="4294967295"
                      step="1"
                      value={form.stok}
                      onChange={(e) =>
                        setForm({ ...form, stok: e.target.value })
                      }
                      placeholder="Belum dicatat"
                      className="w-full rounded-md border border-admin-border bg-admin-neutral-muted px-3 py-3 text-xs text-admin-text outline-none focus:border-admin-tertiary"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-2 block text-xs font-bold text-admin-text">
                      Informasi Gizi
                    </label>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {(
                        ["kalori", "protein", "karbohidrat", "lemak"] as const
                      ).map((key) => (
                        <label
                          key={key}
                          className="text-[11px] capitalize text-admin-text-muted"
                        >
                          {key}
                          <input
                            type="number"
                            min="0"
                            step="0.1"
                            value={form[key]}
                            onChange={(event) =>
                              setForm((current) => ({
                                ...current,
                                [key]: event.target.value,
                              }))
                            }
                            className="mt-1 w-full rounded-md border border-admin-border bg-admin-neutral-muted px-3 py-2 text-xs text-admin-text outline-none focus:border-admin-tertiary"
                          />
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* DESCRIPTION */}
                  <div>
                    <label className="mb-2 block text-xs font-bold text-admin-text">
                      Deskripsi Lengkap Produk/Layanan
                    </label>

                    <textarea
                      required
                      rows={3}
                      value={form.deskripsi}
                      onChange={(e) =>
                        setForm({ ...form, deskripsi: e.target.value })
                      }
                      placeholder="Jelaskan spesifikasi produk, keandalan, manfaat, dan ketentuan layanan..."
                      className="w-full resize-y rounded-md border border-admin-border bg-admin-neutral-muted px-3 py-3 text-xs leading-relaxed text-admin-text outline-none focus:border-admin-tertiary"
                    />
                  </div>
                  {/* SLUG */}
                  <div>
                    <label className="mb-2 block text-xs font-bold text-admin-text">
                      Slug URL
                    </label>

                    <input
                      required
                      pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                      value={form.slug}
                      onChange={(e) =>
                        setForm({ ...form, slug: e.target.value })
                      }
                      className="w-full rounded-md border border-admin-border bg-admin-neutral-muted px-3 py-3 text-xs text-admin-text outline-none focus:border-admin-tertiary"
                    />
                  </div>

                  {/* AVAILABILITY */}
                  <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-admin-border p-3">
                    <input
                      type="checkbox"
                      checked={form.tersedia}
                      onChange={(e) =>
                        setForm({ ...form, tersedia: e.target.checked })
                      }
                      className="mt-0.5 h-4 w-4 accent-admin-primary"
                    />

                    <span>
                      <span className="block text-xs font-bold text-admin-text">
                        Tampilkan sebagai produk tersedia
                      </span>
                      <span className="mt-1 block text-[10px] text-admin-text-muted">
                        Produk dapat ditampilkan pada katalog publik.
                      </span>
                    </span>
                  </label>

                  {/* FORM ERROR */}
                  {error && (
                    <div
                      role="alert"
                      className="rounded-md bg-red-50 p-3 text-xs text-red-700"
                    >
                      {error}
                    </div>
                  )}

                  {/* FORM ACTION */}
                  <div className="flex flex-wrap justify-end gap-2 border-t border-admin-border-soft pt-4">
                    <button
                      type="button"
                      onClick={closeForm}
                      disabled={loading || uploading}
                      className="rounded-md bg-admin-primary-soft px-4 py-3 text-xs font-bold text-admin-text transition hover:bg-admin-primary-soft disabled:opacity-50"
                    >
                      Batal
                    </button>

                    <button
                      type="submit"
                      disabled={loading || uploading}
                      className="flex items-center gap-2 rounded-md bg-admin-primary px-5 py-3 text-xs font-bold text-white transition hover:bg-admin-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <Save size={15} />
                      {loading
                        ? "Menyimpan..."
                        : editing
                          ? "Simpan Perubahan"
                          : "Simpan Produk"}
                    </button>
                  </div>
                </form>
              </div>
            </div>,
            document.body,
          )}
      </section>
    </div>
  );
}

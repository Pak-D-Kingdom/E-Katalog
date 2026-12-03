"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Eye, Image as ImageIcon, ImageOff, Loader2, RefreshCw, Save, X } from "lucide-react";
import Swal from "sweetalert2";
import { api } from "@/lib/types";

type ReviewCandidate = {
  id: number;
  image_url: string;
  thumbnail_url: string | null;
  judul: string | null;
};

type ReviewItem = {
  id: number;
  kode_produk: string;
  nama_produk: string;
  foto_url: string | null;
  foto_dicek_pada: string | null;
  kategori: { nama_kategori: string } | null;
  kandidat_gambar: ReviewCandidate[];
};

type ReviewResponse = {
  items: ReviewItem[];
  counts: { total: number; belum: number; sudah: number };
};

type Category = { id: number; nama_kategori: string };
type Subcategory = { id: number; nama_subkategori: string; kategori_id: number };

type ReviewPayloadItem = { produkId: number; fotoUrl?: string };

function SafeImg({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className={`flex items-center justify-center bg-admin-primary-soft text-admin-tertiary ${className ?? ""}`}>
        <ImageIcon size={22} />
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

const fmt = (value: number) => new Intl.NumberFormat("id-ID").format(value);

const formatCheckedAt = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value))
    : "-";

async function postReview(items: ReviewPayloadItem[]) {
  const response = await fetch("/api/image-finder/review", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ items }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const problems = Array.isArray(result.problems) ? result.problems : [];
    throw new Error(
      problems.length > 0
        ? `URL gambar gagal: ${problems.map((p: { produkId: number; reason: string }) => `#${p.produkId} ${p.reason}`).join(" · ")}`
        : typeof result.error === "string"
          ? result.error
          : "Gagal menyimpan hasil pengecekan."
    );
  }
}

function ImageEditorPanel({
  draft,
  candidates,
  alt,
  onChange,
  onCancel,
}: {
  draft: string;
  candidates: ReviewCandidate[];
  alt: string;
  onChange: (value: string) => void;
  onCancel: () => void;
}) {
  return (
    <div className="mt-2 space-y-2 rounded-lg bg-admin-neutral p-2">
      <label className="block text-[10px] font-semibold text-admin-text-muted">
        URL gambar baru
        <input
          type="url"
          autoFocus
          value={draft}
          onChange={(e) => onChange(e.target.value)}
          placeholder="https://..."
          className="mt-1 w-full rounded-md border border-admin-border bg-admin-surface px-2 py-1.5 text-[11px] text-admin-text"
        />
      </label>
      {candidates.length > 0 && (
        <div>
          <p className="text-[10px] font-semibold text-admin-text-muted">Kandidat tersimpan</p>
          <div className="mt-1 grid grid-cols-4 gap-1">
            {candidates.map((candidate) => {
              const url = candidate.thumbnail_url || candidate.image_url;
              const selected = draft.trim() === candidate.image_url;
              return (
                <button
                  key={candidate.id}
                  type="button"
                  title={candidate.judul ?? "Pakai gambar ini"}
                  aria-label={candidate.judul ?? "Pakai gambar ini"}
                  onClick={() => onChange(candidate.image_url)}
                  className={`overflow-hidden rounded border-2 bg-admin-surface ${selected ? "border-admin-primary" : "border-transparent hover:border-admin-border"}`}
                >
                  <SafeImg src={url} alt={candidate.judul ?? alt} className="h-10 w-full object-contain" />
                </button>
              );
            })}
          </div>
        </div>
      )}
      <button
        type="button"
        onClick={onCancel}
        className="inline-flex items-center gap-1 text-[10px] font-semibold text-admin-text-muted hover:underline"
      >
        <X size={12} /> Batal ubah
      </button>
    </div>
  );
}

export default function ImageReviewQueue() {
  const [data, setData] = useState<ReviewResponse | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [openIds, setOpenIds] = useState<number[]>([]);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [categories, setCategories] = useState<Category[]>([]);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [kategoriId, setKategoriId] = useState("");
  const [subkategoriId, setSubkategoriId] = useState("");
  const [modalOpen, setModalOpen] = useState(false);

  const load = useCallback(async (targetPage: number) => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ page: String(targetPage) });
      if (kategoriId) params.set("kategoriId", kategoriId);
      if (subkategoriId) params.set("subkategoriId", subkategoriId);
      const result = await api<ReviewResponse>(`/api/image-finder/review?${params.toString()}`);
      setData(result);
      setPage(targetPage);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat antrean.");
    } finally {
      setLoading(false);
    }
  }, [kategoriId, subkategoriId]);

  useEffect(() => {
    void (async () => {
      try {
        const [cat, sub] = await Promise.all([
          api<{ kategori: Category[] }>("/api/kategori"),
          api<{ subkategori: Subcategory[] }>("/api/subkategori"),
        ]);
        setCategories(cat.kategori);
        setSubcategories(sub.subkategori);
      } catch {
        // Filter opsional; antrean tetap jalan tanpa daftar kategori.
      }
    })();
  }, []);

  useEffect(() => {
    setDrafts({});
    setOpenIds([]);
    void load(1);
  }, [load]);

  const items = data?.items ?? [];
  const counts = data?.counts ?? { total: 0, belum: 0, sudah: 0 };
  const progress = counts.total > 0 ? Math.round((counts.sudah / counts.total) * 100) : 0;
  const changedCount = Object.values(drafts).filter((url) => url.trim()).length;
  const openDraftEmpty = openIds.some((id) => !(drafts[id] ?? "").trim());
  const subcategoryOptions = subcategories.filter((sub) => String(sub.kategori_id) === kategoriId);

  function openPanel(id: number) {
    setOpenIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setDrafts((prev) => (prev[id] !== undefined ? prev : { ...prev, [id]: "" }));
  }

  function closePanel(id: number) {
    setOpenIds((prev) => prev.filter((value) => value !== id));
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }

  async function handleSave() {
    if (saving || items.length === 0) return;

    const payload = items.map((item) => ({
      produkId: item.id,
      fotoUrl: drafts[item.id]?.trim() || undefined,
    }));

    setSaving(true);
    try {
      await postReview(payload);
      setDrafts({});
      setOpenIds([]);
      await load(1);
      await Swal.fire({
        title: "Tersimpan",
        text: `${payload.length} produk dicek${changedCount > 0 ? `, ${changedCount} gambar diganti` : ""}. Lanjut ke 10 berikutnya.`,
        icon: "success",
        confirmButtonColor: "#A83D00",
        timer: 1800,
        showConfirmButton: false,
      });
    } catch (e) {
      await Swal.fire("Gagal", e instanceof Error ? e.message : "Gagal menyimpan.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-2xl border border-admin-border bg-admin-surface p-4 shadow-sm sm:p-5" aria-label="Verifikasi gambar produk">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-base font-bold text-admin-text">
            <ImageIcon size={19} className="shrink-0 text-admin-tertiary" />
            Verifikasi Gambar Produk
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-admin-text-muted">
            Periksa 10 gambar berikutnya. Klik <b>Ubah gambar</b> untuk yang salah; yang tidak diubah otomatis dianggap benar dan tidak muncul lagi.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-admin-border bg-admin-neutral px-3 py-2 text-xs font-bold text-admin-text hover:bg-admin-neutral-muted"
          >
            <Eye size={15} /> Sudah dicek ({fmt(counts.sudah)})
          </button>
          <button
            type="button"
            onClick={() => void load(page)}
            disabled={loading || saving}
            className="inline-flex items-center gap-2 rounded-lg border border-admin-border bg-admin-neutral px-3 py-2 text-xs font-bold text-admin-text hover:bg-admin-neutral-muted disabled:opacity-50"
          >
            <RefreshCw size={15} /> Muat ulang
          </button>
        </div>
      </div>

      <div className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-admin-text-muted">
          <span>
            <b className="text-admin-text">{fmt(counts.sudah)}</b> dari {fmt(counts.total)} produk sudah dicek
          </span>
          <span>{fmt(counts.belum)} tersisa</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-admin-border">
          <div className="h-full rounded-full bg-admin-primary transition-all" style={{ width: `${progress}%` }} />
        </div>
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:max-w-2xl">
        <label className="text-[11px] font-semibold text-admin-text-muted">
          Kategori
          <select
            className="field mt-1 !py-2 text-xs"
            value={kategoriId}
            disabled={loading || saving}
            onChange={(e) => {
              setKategoriId(e.target.value);
              setSubkategoriId("");
            }}
          >
            <option value="">Semua kategori</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.nama_kategori}
              </option>
            ))}
          </select>
        </label>
        <label className="text-[11px] font-semibold text-admin-text-muted">
          Subkategori
          <select
            className="field mt-1 !py-2 text-xs"
            value={subkategoriId}
            disabled={!kategoriId || loading || saving}
            onChange={(e) => setSubkategoriId(e.target.value)}
          >
            <option value="">{kategoriId ? "Semua subkategori" : "Pilih kategori dulu"}</option>
            {subcategoryOptions.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.nama_subkategori}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}

      {loading && items.length === 0 ? (
        <p className="mt-6 flex items-center gap-2 text-sm text-admin-text-muted">
          <Loader2 size={16} className="animate-spin" /> Memuat antrean...
        </p>
      ) : items.length === 0 ? (
        <p className="mt-6 rounded-xl bg-admin-neutral p-4 text-sm text-admin-text-muted">
          {counts.total === 0 ? "Tidak ada produk bergambar pada filter ini." : "Semua produk bergambar sudah dicek."}
        </p>
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {items.map((item) => {
            const isOpen = openIds.includes(item.id);
            const draft = drafts[item.id] ?? "";
            const draftUrl = draft.trim();
            const previewUrl = /^https?:\/\//i.test(draftUrl) ? draftUrl : item.foto_url;
            return (
              <article key={item.id} className="flex min-w-0 flex-col rounded-xl border border-admin-border p-2.5">
                <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-admin-neutral">
                  {previewUrl ? (
                    <SafeImg key={previewUrl} src={previewUrl} alt={item.nama_produk} className="h-full w-full object-contain" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-admin-text-muted">
                      <ImageOff size={26} />
                    </div>
                  )}
                  {previewUrl !== item.foto_url && (
                    <span className="absolute left-1.5 top-1.5 rounded-full bg-admin-primary px-2 py-0.5 text-[10px] font-bold text-white">
                      Preview baru
                    </span>
                  )}
                </div>
                <p className="mt-2 line-clamp-2 min-h-[2.25rem] text-xs font-bold leading-snug text-admin-text">{item.nama_produk}</p>
                <p className="text-[11px] text-admin-text-muted">{item.kode_produk}</p>

                {!isOpen ? (
                  <button
                    type="button"
                    onClick={() => openPanel(item.id)}
                    className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-admin-border bg-admin-neutral px-3 py-1.5 text-[11px] font-bold text-admin-text hover:bg-admin-neutral-muted"
                  >
                    <ImageIcon size={13} /> Ubah gambar
                  </button>
                ) : (
                  <ImageEditorPanel
                    draft={draft}
                    candidates={item.kandidat_gambar}
                    alt={item.nama_produk}
                    onChange={(value) => setDrafts((prev) => ({ ...prev, [item.id]: value }))}
                    onCancel={() => closePanel(item.id)}
                  />
                )}
              </article>
            );
          })}
        </div>
      )}

      {items.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-admin-border pt-4">
          <p className="text-xs text-admin-text-muted">
            {changedCount > 0 ? `${changedCount} gambar akan diganti` : "Tidak ada gambar yang diganti"} ·{" "}
            {items.length} produk akan ditandai sudah dicek
          </p>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving || openDraftEmpty}
            className="inline-flex items-center gap-2 rounded-lg bg-admin-primary px-4 py-2 text-sm font-bold text-white hover:bg-admin-primary/90 disabled:opacity-50"
          >
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            {saving ? "Menyimpan..." : "Simpan & lanjut"}
          </button>
        </div>
      )}
      {openDraftEmpty && (
        <p className="mt-2 text-right text-[11px] text-amber-700">
          Isi URL gambar atau klik Batal ubah sebelum menyimpan.
        </p>
      )}

      {modalOpen && (
        <CheckedImagesModal
          kategoriId={kategoriId}
          subkategoriId={subkategoriId}
          onClose={() => setModalOpen(false)}
        />
      )}
    </section>
  );
}

function CheckedImagesModal({
  kategoriId,
  subkategoriId,
  onClose,
}: {
  kategoriId: string;
  subkategoriId: string;
  onClose: () => void;
}) {
  const [data, setData] = useState<ReviewResponse | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [openIds, setOpenIds] = useState<number[]>([]);
  const [drafts, setDrafts] = useState<Record<number, string>>({});

  const load = useCallback(async (targetPage: number) => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ status: "checked", page: String(targetPage), pageSize: "20" });
      if (kategoriId) params.set("kategoriId", kategoriId);
      if (subkategoriId) params.set("subkategoriId", subkategoriId);
      const result = await api<ReviewResponse>(`/api/image-finder/review?${params.toString()}`);
      setData(result);
      setPage(targetPage);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat produk yang sudah dicek.");
    } finally {
      setLoading(false);
    }
  }, [kategoriId, subkategoriId]);

  useEffect(() => {
    void load(1);
  }, [load]);

  const items = data?.items ?? [];
  const total = data?.counts.sudah ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / 20));
  const visibleIds = new Set(items.map((item) => item.id));
  const openDraftEmpty = openIds.some((id) => visibleIds.has(id) && !(drafts[id] ?? "").trim());
  const changedItems = Object.entries(drafts)
    .map(([id, url]) => ({ produkId: Number(id), fotoUrl: url.trim() }))
    .filter((item) => item.fotoUrl.length > 0);

  function openPanel(id: number) {
    setOpenIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setDrafts((prev) => (prev[id] !== undefined ? prev : { ...prev, [id]: "" }));
  }

  function closePanel(id: number) {
    setOpenIds((prev) => prev.filter((value) => value !== id));
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }

  async function handleSave() {
    if (saving || changedItems.length === 0) return;
    setSaving(true);
    try {
      await postReview(changedItems);
      setDrafts({});
      setOpenIds([]);
      await load(1);
      await Swal.fire({
        title: "Tersimpan",
        text: `${changedItems.length} gambar diperbarui. Produk tetap berstatus sudah dicek.`,
        icon: "success",
        confirmButtonColor: "#A83D00",
        timer: 1800,
        showConfirmButton: false,
      });
    } catch (e) {
      await Swal.fire("Gagal", e instanceof Error ? e.message : "Gagal menyimpan.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-admin-primary/50 p-3 backdrop-blur-[1px] sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="checked-images-title"
      onMouseDown={(event) => event.target === event.currentTarget && !saving && onClose()}
    >
      <div className="w-full max-w-4xl rounded-2xl bg-admin-surface shadow-xl">
        <header className="flex items-start justify-between gap-3 border-b border-admin-border p-4">
          <div className="min-w-0">
            <h3 id="checked-images-title" className="flex items-center gap-2 text-base font-bold text-admin-text">
              <Eye size={18} className="shrink-0 text-admin-tertiary" /> Produk sudah ditandai benar
            </h3>
            <p className="mt-1 text-xs text-admin-text-muted">
              {fmt(total)} produk · halaman {page} dari {totalPages}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Tutup"
            className="rounded-lg border border-admin-border bg-admin-neutral p-1.5 text-admin-text-muted hover:bg-admin-neutral-muted disabled:opacity-50"
          >
            <X size={16} />
          </button>
        </header>

        <div className="max-h-[60vh] overflow-y-auto p-4">
          {error && <p className="rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}
          {loading && items.length === 0 ? (
            <p className="flex items-center gap-2 text-sm text-admin-text-muted">
              <Loader2 size={16} className="animate-spin" /> Memuat...
            </p>
          ) : items.length === 0 ? (
            <p className="rounded-xl bg-admin-neutral p-4 text-sm text-admin-text-muted">
              Belum ada produk yang ditandai benar pada filter ini.
            </p>
          ) : (
            <div className="space-y-2">
              {items.map((item) => {
                const isOpen = openIds.includes(item.id);
                const draft = drafts[item.id] ?? "";
                const draftUrl = draft.trim();
                const previewUrl = /^https?:\/\//i.test(draftUrl) ? draftUrl : item.foto_url;
                return (
                  <div key={item.id} className="rounded-xl border border-admin-border p-2.5">
                    <div className="flex flex-wrap items-start gap-3">
                      <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-admin-neutral">
                        {previewUrl ? (
                          <SafeImg key={previewUrl} src={previewUrl} alt={item.nama_produk} className="h-full w-full object-contain" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-admin-text-muted">
                            <ImageOff size={20} />
                          </div>
                        )}
                        {previewUrl !== item.foto_url && (
                          <span className="absolute inset-x-0 bottom-0 bg-admin-primary text-center text-[9px] font-bold text-white">
                            Baru
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-admin-text">{item.nama_produk}</p>
                        <p className="text-[11px] text-admin-text-muted">
                          {item.kode_produk}
                          {item.kategori ? ` · ${item.kategori.nama_kategori}` : ""}
                        </p>
                        <p className="text-[11px] text-admin-text-muted">Dicek: {formatCheckedAt(item.foto_dicek_pada)}</p>
                      </div>
                      {!isOpen && (
                        <button
                          type="button"
                          onClick={() => openPanel(item.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-admin-border bg-admin-neutral px-3 py-1.5 text-[11px] font-bold text-admin-text hover:bg-admin-neutral-muted"
                        >
                          <ImageIcon size={13} /> Ubah gambar
                        </button>
                      )}
                    </div>
                    {isOpen && (
                      <ImageEditorPanel
                        draft={draft}
                        candidates={item.kandidat_gambar}
                        alt={item.nama_produk}
                        onChange={(value) => setDrafts((prev) => ({ ...prev, [item.id]: value }))}
                        onCancel={() => closePanel(item.id)}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-admin-border p-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void load(page - 1)}
              disabled={page <= 1 || loading || saving}
              className="inline-flex items-center gap-1 rounded-lg border border-admin-border bg-admin-neutral px-2.5 py-1.5 text-[11px] font-bold text-admin-text hover:bg-admin-neutral-muted disabled:opacity-50"
            >
              <ChevronLeft size={14} /> Sebelumnya
            </button>
            <span className="text-xs text-admin-text-muted">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => void load(page + 1)}
              disabled={page >= totalPages || loading || saving}
              className="inline-flex items-center gap-1 rounded-lg border border-admin-border bg-admin-neutral px-2.5 py-1.5 text-[11px] font-bold text-admin-text hover:bg-admin-neutral-muted disabled:opacity-50"
            >
              Berikutnya <ChevronRight size={14} />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {openDraftEmpty && (
              <span className="text-[11px] text-amber-700">Isi URL gambar atau klik Batal ubah.</span>
            )}
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving || changedItems.length === 0 || openDraftEmpty}
              className="inline-flex items-center gap-2 rounded-lg bg-admin-primary px-4 py-2 text-sm font-bold text-white hover:bg-admin-primary/90 disabled:opacity-50"
            >
              {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
              {saving ? "Menyimpan..." : `Simpan perubahan${changedItems.length > 0 ? ` (${changedItems.length})` : ""}`}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

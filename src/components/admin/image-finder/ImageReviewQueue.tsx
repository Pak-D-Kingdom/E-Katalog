"use client";

import { useCallback, useEffect, useState } from "react";
import { Image as ImageIcon, ImageOff, Loader2, RefreshCw, Save, X } from "lucide-react";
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
  kategori: { nama_kategori: string } | null;
  kandidat_gambar: ReviewCandidate[];
};

type ReviewResponse = {
  items: ReviewItem[];
  counts: { total: number; belum: number; sudah: number };
};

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

export default function ImageReviewQueue() {
  const [data, setData] = useState<ReviewResponse | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);
  const [drafts, setDrafts] = useState<Record<number, string>>({});

  const load = useCallback(async (targetPage: number) => {
    setLoading(true);
    setError("");
    try {
      const result = await api<ReviewResponse>(`/api/image-finder/review?page=${targetPage}`);
      setData(result);
      setPage(targetPage);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat antrean.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(1);
  }, [load]);

  const items = data?.items ?? [];
  const counts = data?.counts ?? { total: 0, belum: 0, sudah: 0 };
  const progress = counts.total > 0 ? Math.round((counts.sudah / counts.total) * 100) : 0;
  const changedCount = Object.values(drafts).filter((url) => url.trim()).length;
  const openDraftEmpty = openId !== null && !(drafts[openId] ?? "").trim();

  function openPanel(id: number) {
    setOpenId(id);
    setDrafts((prev) => ({ ...prev, [id]: "" }));
  }

  function closePanel(id: number) {
    setOpenId(null);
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
      const response = await fetch("/api/image-finder/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: payload }),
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

      setDrafts({});
      setOpenId(null);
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
        <button
          type="button"
          onClick={() => void load(page)}
          disabled={loading || saving}
          className="inline-flex items-center gap-2 rounded-lg border border-admin-border bg-admin-neutral px-3 py-2 text-xs font-bold text-admin-text hover:bg-admin-neutral-muted disabled:opacity-50"
        >
          <RefreshCw size={15} /> Muat ulang
        </button>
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

      {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}

      {loading && items.length === 0 ? (
        <p className="mt-6 flex items-center gap-2 text-sm text-admin-text-muted">
          <Loader2 size={16} className="animate-spin" /> Memuat antrean...
        </p>
      ) : items.length === 0 ? (
        <p className="mt-6 rounded-xl bg-admin-neutral p-4 text-sm text-admin-text-muted">
          Semua produk bergambar sudah dicek.
        </p>
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {items.map((item) => {
            const isOpen = openId === item.id;
            const draft = drafts[item.id] ?? "";
            return (
              <article key={item.id} className="flex min-w-0 flex-col rounded-xl border border-admin-border p-2.5">
                <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-admin-neutral">
                  {item.foto_url ? (
                    <SafeImg key={item.foto_url} src={item.foto_url} alt={item.nama_produk} className="h-full w-full object-contain" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-admin-text-muted">
                      <ImageOff size={26} />
                    </div>
                  )}
                </div>
                <p className="mt-2 line-clamp-2 text-xs font-bold leading-snug text-admin-text">{item.nama_produk}</p>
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
                  <div className="mt-2 space-y-2 rounded-lg bg-admin-neutral p-2">
                    <label className="block text-[10px] font-semibold text-admin-text-muted">
                      URL gambar baru
                      <input
                        type="url"
                        autoFocus
                        value={draft}
                        onChange={(e) => setDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))}
                        placeholder="https://..."
                        className="mt-1 w-full rounded-md border border-admin-border bg-admin-surface px-2 py-1.5 text-[11px] text-admin-text"
                      />
                    </label>
                    {item.kandidat_gambar.length > 0 && (
                      <div>
                        <p className="text-[10px] font-semibold text-admin-text-muted">Kandidat tersimpan</p>
                        <div className="mt-1 grid grid-cols-4 gap-1">
                          {item.kandidat_gambar.map((candidate) => {
                            const url = candidate.thumbnail_url || candidate.image_url;
                            const selected = draft.trim() === candidate.image_url;
                            return (
                              <button
                                key={candidate.id}
                                type="button"
                                title={candidate.judul ?? "Pakai gambar ini"}
                                aria-label={candidate.judul ?? "Pakai gambar ini"}
                                onClick={() => setDrafts((prev) => ({ ...prev, [item.id]: candidate.image_url }))}
                                className={`overflow-hidden rounded border-2 bg-admin-surface ${selected ? "border-admin-primary" : "border-transparent hover:border-admin-border"}`}
                              >
                                <SafeImg src={url} alt={candidate.judul ?? item.nama_produk} className="h-10 w-full object-contain" />
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => closePanel(item.id)}
                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-admin-text-muted hover:underline"
                    >
                      <X size={12} /> Batal ubah
                    </button>
                  </div>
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
    </section>
  );
}


"use client";

import { useCallback, useEffect, useState } from "react";
import {
    Search,
    SlidersHorizontal,
    ExternalLink,
    Headset,
    CheckCircle2,
    XCircle,
    Package,
} from "lucide-react";
import { getProductDescription } from "@/lib/types";
import Link from "next/link";
import Pagination from "@/components/admin/Pagination";
import ResetSearchButton from "@/components/admin/ResetSearchButton";

interface Product {
    id: number;
    kodeProduk: string;
    namaProduk: string;
    slug: string;
    deskripsi: string;
    jenisHarga: "tetap" | "rentang";
    harga: number | null;
    hargaMin: number | null;
    hargaMax: number | null;
    satuan: string;
    fotoUrl: string | null;
    tersedia: boolean;
    kategori: string;
    subkategori: string;
    diperbaruiPada: string;
}

interface OrderDetail {
    namaProduk: string;
    jumlah: number;
}

interface Order {
    id: number;
    kodePesanan: string;
    namaPemesan: string;
    namaSekolah: string | null;
    teleponPemesan: string | null;
    totalHarga: number;
    totalHargaMax: number | null;
    dibuatPada: string;
    detailPesanan: OrderDetail[];
}

interface DashboardActivityResponse {
    produk: Product[];
    pesanan: Order[];
    kategori: { id: string; nama: string }[];
    pagination: { total: number; page: number; totalPages: number };
    nomorWhatsapp: string | null;
    error?: string;
}

function formatRupiah(value: number) {
    return new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        maximumFractionDigits: 0,
    }).format(value);
}

function formatDate(value: string) {
    return new Intl.DateTimeFormat("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
    }).format(new Date(value));
}

function ProductThumbnail({
    image,
    name,
}: {
    image: string | null;
    name: string;
}) {
    return (
        <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-md bg-admin-primary-soft">
            {image ? (
                <img
                    src={image}
                    alt={name}
                    className="h-full w-full object-cover"
                />
            ) : (
                <Package size={21} className="text-admin-text-muted" />
            )}
        </div>
    );
}

export default function DashboardBottom() {
    const [products, setProducts] = useState<Product[]>([]);
    const [orders, setOrders] = useState<Order[]>([]);
    const [categories, setCategories] = useState<
        DashboardActivityResponse["kategori"]
    >([]);
    const [totalProducts, setTotalProducts] = useState(0);
    const [nomorWhatsapp, setNomorWhatsapp] = useState<string | null>(null);

    const [search, setSearch] = useState("");
    const [category, setCategory] = useState("all");
    const [page, setPage] = useState(1);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const pageSize = 5;

    const loadDashboardActivity = useCallback(
        async (requestedPage: number, query: string, categoryId: string, signal: AbortSignal) => {
            setLoading(true);
            setError("");

            const params = new URLSearchParams({
                page: String(requestedPage),
                q: query.trim(),
                kategori: categoryId,
            });

            try {
                const response = await fetch(
                    `/api/dashboard/activity?${params}`,
                    { cache: "no-store", signal }
                );
                const result =
                    (await response.json()) as DashboardActivityResponse;

                if (!response.ok) {
                    throw new Error(
                        result.error || "Gagal mengambil data dashboard."
                    );
                }

                setProducts(result.produk);
                setOrders(result.pesanan);
                setCategories(result.kategori);
                setTotalProducts(result.pagination.total);
                setNomorWhatsapp(result.nomorWhatsapp);

                if (result.pagination.page !== requestedPage) {
                    setPage(result.pagination.page);
                }
            } catch (err) {
                if (!signal.aborted) {
                    setError(
                        err instanceof Error
                            ? err.message
                            : "Terjadi kesalahan saat mengambil data."
                    );
                }
            } finally {
                if (!signal.aborted) setLoading(false);
            }
        },
        []
    );

    useEffect(() => {
        const controller = new AbortController();
        const timeout = window.setTimeout(() => {
            void loadDashboardActivity(page, search, category, controller.signal);
        }, search.trim() ? 250 : 0);

        return () => {
            window.clearTimeout(timeout);
            controller.abort();
        };
    }, [page, search, category, loadDashboardActivity]);

    const visibleProducts = products;

    function changeSearch(value: string) {
        setSearch(value);
        setPage(1);
    }

    function changeCategory(value: string) {
        setCategory(value);
        setPage(1);
    }

    const safeWhatsapp = nomorWhatsapp?.replace(/\D/g, "") ?? "";

    return (
        <section className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(320px,1fr)]">

            {/* KATALOG PRODUK */}
            <div className="min-w-0 rounded-2xl border border-admin-border bg-admin-surface p-5 shadow-sm sm:p-6">

                {/* HEADER KATALOG PRODUK */}
                <div className="mb-5 flex min-w-0 flex-col gap-3">
                    {/* Judul */}
                    <div className="min-w-0">
                        <h2 className="text-[19px] font-semibold text-admin-text">
                            Katalog Produk
                        </h2>

                        <p className="mt-1 text-[12px] leading-relaxed text-admin-text-muted">
                            Kontrol visibilitas dan informasi produk pada katalog publik
                        </p>
                    </div>

                    {/* Pencarian dan Filter Kategori */}
                    <div className="flex w-full min-w-0 flex-wrap items-center gap-2">

                        {/* Search */}
                        <div className="flex min-w-0 flex-1 basis-[190px] items-center gap-2 rounded-md bg-admin-primary-soft px-3 py-2">
                            <Search
                                size={15}
                                className="shrink-0 text-admin-text-muted"
                            />

                            <input
                                value={search}
                                onChange={(event) =>
                                    changeSearch(event.target.value)
                                }
                                placeholder="Cari nama / SKU..."
                                className="w-full min-w-0 bg-transparent text-[11px] text-admin-text outline-none placeholder:text-admin-text-muted"
                            />
                        </div>

                        {/* Filter Kategori */}
                        <div className="flex min-w-0 flex-1 basis-[140px] items-center gap-2 rounded-md bg-admin-primary-soft px-2 sm:w-[170px] sm:flex-none">

                            <SlidersHorizontal
                                size={16}
                                className="shrink-0 text-admin-text"
                            />

                            <select
                                value={category}
                                onChange={(event) =>
                                    changeCategory(event.target.value)
                                }
                                aria-label="Filter kategori produk"
                                className="w-full min-w-0 flex-1 cursor-pointer bg-transparent py-2 text-[10px] text-admin-text outline-none"
                            >
                                <option value="all">Semua</option>

                                {categories.map((item) => (
                                    <option key={item.id} value={item.id}>
                                        {item.nama}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <ResetSearchButton
                            onReset={() => {
                                setSearch("");
                                setCategory("all");
                                setPage(1);
                            }}
                            disabled={loading || (!search.trim() && category === "all")}
                        />
                    </div>
                </div>

                {/* ERROR */}
                {error && (
                    <div className="mb-4 rounded-md bg-red-50 p-3 text-[12px] text-red-600">
                        {error}
                    </div>
                )}

                {/* TABEL PRODUK */}
                <div className="w-full overflow-x-auto rounded-md">
                    <table className="w-full min-w-[1050px] border-collapse text-left">
                        <thead>
                            <tr className="bg-admin-primary-soft text-[10px] font-bold uppercase tracking-wide text-admin-text-muted">
                                <th className="px-3 py-3">Foto, Produk & SKU</th>
                                <th className="px-3 py-3">Kategori</th>
                                <th className="px-3 py-3">Subkategori</th>
                                <th className="px-3 py-3">Jenis Harga</th>
                                <th className="px-3 py-3">Rincian Harga</th>
                                <th className="px-3 py-3">Satuan Produk</th>
                                <th className="px-3 py-3">Deskripsi</th>
                                <th className="px-3 py-3">Slug URL</th>
                                <th className="px-3 py-3 text-center">Ketersediaan</th>
                            </tr>
                        </thead>

                        <tbody>
                            {!loading &&
                                visibleProducts.map((product) => (
                                    <tr
                                        key={product.id}
                                        className="border-b border-admin-border-soft last:border-0 align-top"
                                    >
                                        {/* Foto, Nama, SKU */}
                                        <td className="min-w-[230px] px-3 py-3">
                                            <div className="flex items-center gap-3">
                                                <ProductThumbnail
                                                    image={product.fotoUrl}
                                                    name={product.namaProduk}
                                                />

                                                <div className="min-w-0">
                                                    <p className="text-[12px] font-bold text-admin-text">
                                                        {product.namaProduk}
                                                    </p>
                                                    <p className="mt-1 text-[9px] text-admin-text-muted">
                                                        SKU: {product.kodeProduk}
                                                    </p>
                                                </div>
                                            </div>
                                        </td>

                                        {/* Kategori */}
                                        <td className="min-w-[140px] px-3 py-3">
                                            <span className="inline-block rounded-md bg-admin-primary-soft px-2 py-1 text-[9px] font-medium text-admin-text">
                                                {product.kategori}
                                            </span>
                                        </td>

                                        {/* Subkategori */}
                                        <td className="min-w-[150px] px-3 py-3 text-[10px] text-admin-text">
                                            {product.subkategori || "—"}
                                        </td>

                                        {/* Jenis Harga */}
                                        <td className="min-w-[120px] px-3 py-3">
                                            <span
                                                className={`inline-block rounded-md px-2 py-1 text-[9px] font-bold ${product.jenisHarga === "rentang"
                                                        ? "bg-admin-tertiary-soft text-admin-tertiary"
                                                        : "bg-admin-tertiary-soft text-admin-tertiary"
                                                    }`}
                                            >
                                                {product.jenisHarga === "rentang"
                                                    ? "Harga Rentang"
                                                    : "Harga Tetap"}
                                            </span>
                                        </td>

                                        {/* Rincian Harga */}
                                        <td className="min-w-[180px] px-3 py-3 text-[11px] font-bold text-admin-text">
                                            {product.jenisHarga === "rentang" ? (
                                                product.hargaMin != null &&
                                                    product.hargaMax != null ? (
                                                    <div>
                                                        <p>
                                                            {formatRupiah(product.hargaMin)}
                                                        </p>
                                                        <p className="mt-1">
                                                            s.d. {formatRupiah(product.hargaMax)}
                                                        </p>
                                                    </div>
                                                ) : (
                                                    "Hubungi Admin"
                                                )
                                            ) : product.harga != null ? (
                                                formatRupiah(product.harga)
                                            ) : (
                                                "Harga belum tersedia"
                                            )}
                                        </td>

                                        {/* Satuan */}
                                        <td className="min-w-[110px] px-3 py-3 text-[10px] text-admin-text">
                                            {product.satuan || "—"}
                                        </td>

                                        {/* Deskripsi */}
                                        <td className="min-w-[260px] max-w-[300px] px-3 py-3">
                                            <p className="whitespace-normal break-words text-[10px] leading-5 text-admin-text-muted">
                                                {getProductDescription(product.deskripsi) || "Belum ada deskripsi"}
                                            </p>
                                        </td>

                                        {/* Slug */}
                                        <td className="min-w-[160px] max-w-[190px] px-3 py-3">
                                            <p className="break-all text-[10px] text-admin-text-muted">
                                                {product.slug || "—"}
                                            </p>
                                        </td>

                                        {/* Status */}
                                        <td className="min-w-[120px] px-3 py-3 text-center">
                                            {product.tersedia ? (
                                                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-green-600">
                                                    <CheckCircle2 size={15} />
                                                    Aktif
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-red-500">
                                                    <XCircle size={15} />
                                                    Tidak aktif
                                                </span>
                                            )}
                                        </td>
                                    </tr>
                                ))}

                            {loading && (
                                <tr>
                                    <td
                                        colSpan={9}
                                        className="px-3 py-10 text-center text-[12px] text-admin-text-muted"
                                    >
                                        Memuat katalog produk...
                                    </td>
                                </tr>
                            )}

                            {!loading && !error && visibleProducts.length === 0 && (
                                <tr>
                                    <td
                                        colSpan={9}
                                        className="px-3 py-10 text-center text-[12px] text-admin-text-muted"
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
                    pageSize={pageSize}
                    totalItems={totalProducts}
                    itemsOnPage={visibleProducts.length}
                    itemLabel="produk terdaftar"
                    isLoading={loading}
                    onPageChange={setPage}
                    className="mt-4 border-t border-admin-border-soft pt-4"
                />

            </div>

            {/* AKTIVITAS PESANAN TERBARU */}
            <div className="min-w-0 rounded-2xl border border-admin-border bg-admin-surface p-5 shadow-sm sm:p-6">
                <div className="flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 text-[18px] font-semibold text-admin-text">
                        <span className="h-3 w-3 rounded-full bg-admin-secondary" />
                        Log Pesanan & Konversi B2B
                    </h2>

                    <span className="rounded-full bg-admin-tertiary-soft px-2.5 py-1 text-[10px] font-semibold text-admin-primary">
                        Real-time
                    </span>
                </div>

                <p className="mb-5 mt-3 text-[11px] leading-relaxed text-admin-text-muted">
                    Informasi pesanan terbaru yang tercatat dalam sistem katalog.
                </p>

                <div className="space-y-2">
                    {!loading && orders.length === 0 && !error && (
                        <div className="rounded-lg border border-dashed border-admin-border bg-admin-neutral-muted px-4 py-10 text-center">
                            <Package
                                size={30}
                                className="mx-auto mb-3 text-admin-text-muted"
                            />

                            <p className="text-[12px] font-semibold text-admin-text">
                                Belum Ada Pesanan
                            </p>

                            <p className="mt-1 text-[10px] leading-relaxed text-admin-text-muted">
                                Pesanan yang masuk akan ditampilkan di bagian ini.
                            </p>
                        </div>
                    )}

                    {loading && (
                        <div className="rounded-lg bg-admin-primary-soft px-4 py-10 text-center text-[11px] text-admin-text-muted">
                            Memuat aktivitas pesanan...
                        </div>
                    )}

                    {!loading &&
                        !error &&
                        orders.map((order) => (
                            <div
                                key={order.id}
                                className="rounded-lg bg-admin-primary-soft p-3"
                            >
                                <div className="mb-2 flex flex-wrap items-center justify-between gap-1">
                                    <p className="text-[10px] font-bold text-admin-tertiary">
                                        {order.kodePesanan}
                                    </p>

                                    <span className="text-[9px] text-admin-text-muted">
                                        {formatDate(order.dibuatPada)}
                                    </span>
                                </div>

                                <h3 className="text-[12px] font-bold leading-snug text-admin-text">
                                    {order.namaPemesan}
                                </h3>

                                {order.namaSekolah && (
                                    <p className="mt-1 text-[10px] text-admin-text-muted">
                                        {order.namaSekolah}
                                    </p>
                                )}

                                <p className="mt-2 text-[10px] leading-relaxed text-admin-text-muted">
                                    {order.detailPesanan
                                        .map(
                                            (detail) =>
                                                `${detail.namaProduk} (${detail.jumlah})`
                                        )
                                        .join(", ") || "Detail produk tidak tersedia"}
                                </p>

                                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-[10px] text-admin-text-muted">
                                        Total Pesanan
                                    </span>

                                    <span className="text-[11px] font-bold text-admin-text">
                                        {order.totalHargaMax == null
                                            ? formatRupiah(order.totalHarga)
                                            : `${formatRupiah(order.totalHarga)} – ${formatRupiah(order.totalHargaMax)} (estimasi)`}
                                    </span>
                                </div>
                            </div>
                        ))}
                </div>

                <Link href="/admin/dashboard/pesanan" className="mt-4 flex items-center justify-between rounded-lg bg-admin-tertiary-soft px-3 py-3 text-xs font-semibold text-admin-primary transition hover:bg-admin-primary-soft">
                    <span>Lihat semua pesanan</span><ExternalLink size={15} />
                </Link>

                {/* NOMOR CS WHATSAPP */}
                <div className="mt-5 flex items-center justify-between gap-3 rounded-lg bg-admin-primary-soft p-4">
                    <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-admin-surface text-admin-tertiary">
                            <Headset size={20} />
                        </div>

                        <div className="min-w-0">
                            <p className="text-[12px] font-bold text-admin-text">
                                Nomor CS WhatsApp Aktif
                            </p>

                            <p className="mt-1 text-[12px] text-admin-text-muted">
                                {safeWhatsapp ? `+${safeWhatsapp}` : "Belum diatur"}
                            </p>

                            <p className="text-[10px] text-admin-text-muted">
                                Sales Procurement
                            </p>
                        </div>
                    </div>

                    <a
                        href={
                            safeWhatsapp
                                ? `https://wa.me/${safeWhatsapp}`
                                : "/admin/dashboard/pengaturan"
                        }
                        target={safeWhatsapp ? "_blank" : undefined}
                        rel={safeWhatsapp ? "noreferrer" : undefined}
                        className="flex shrink-0 items-center gap-1 rounded-md bg-admin-surface px-3 py-2 text-[10px] font-bold text-admin-text transition hover:bg-admin-neutral-muted"
                    >
                        {safeWhatsapp ? "Hubungi" : "Atur"}
                        <ExternalLink size={12} />
                    </a>
                </div>
            </div>
        </section>
    );
}


"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import {
  Eye,
  Search,
  MessageCircle,
  RefreshCw,
  Package,
  PackageCheck,
  Clock,
  ThumbsUp,
  Truck,
  CheckCircle2,
  XCircle,
  CreditCard,
  BadgeCheck,
  Download,
  FileSpreadsheet,
  X,
} from "lucide-react";
import { createPortal } from "react-dom";
import { api, rupiah } from "@/lib/types";
import Pagination from "@/components/admin/Pagination";
import ResetSearchButton from "@/components/admin/ResetSearchButton";

type StatusPesanan =
  | "menunggu_konfirmasi"
  | "dikonfirmasi"
  | "diproses"
  | "dikirim"
  | "selesai"
  | "dibatalkan";

type StatusPembayaran =
  | "belum_dibayar"
  | "menunggu_verifikasi"
  | "lunas"
  | "ditolak"
  | "dikembalikan";

type Detail = {
  id: number;
  nama_produk: string;
  jumlah: number;
  harga_satuan: string | number;
  harga_satuan_max: string | number | null;
  subtotal: string | number;
  subtotal_max: string | number | null;
};

type Order = {
  id: number;
  kode_pesanan: string;
  nama_pemesan: string;
  nama_sekolah: string | null;
  telepon_pemesan: string | null;
  catatan: string | null;
  total_harga: string | number;
  total_harga_max: string | number | null;
  dibuat_pada: string;
  status_pesanan: StatusPesanan;
  status_pembayaran: StatusPembayaran;
  detail_pesanan: Detail[];
};

type StatusUpdate = Partial<
  Pick<Order, "status_pesanan" | "status_pembayaran">
>;

const paymentLabels: Record<StatusPembayaran, string> = {
  belum_dibayar: "Belum Dibayar",
  menunggu_verifikasi: "Menunggu Verifikasi",
  lunas: "Lunas",
  ditolak: "Ditolak",
  dikembalikan: "Dikembalikan",
};

const orderLabels: Record<StatusPesanan, string> = {
  menunggu_konfirmasi: "Menunggu Konfirmasi",
  dikonfirmasi: "Dikonfirmasi",
  diproses: "Diproses",
  dikirim: "Dikirim",
  selesai: "Selesai",
  dibatalkan: "Dibatalkan",
};

const paymentColors: Record<StatusPembayaran, string> = {
  belum_dibayar: "bg-amber-50 text-amber-700",
  menunggu_verifikasi: "bg-admin-tertiary-soft text-admin-tertiary",
  lunas: "bg-green-50 text-green-700",
  ditolak: "bg-red-50 text-red-700",
  dikembalikan: "bg-admin-neutral text-admin-text-muted",
};

const orderColors: Record<StatusPesanan, string> = {
  menunggu_konfirmasi: "bg-amber-50 text-amber-700",
  dikonfirmasi: "bg-admin-tertiary-soft text-admin-tertiary",
  diproses: "bg-admin-primary-soft text-admin-primary",
  dikirim: "bg-admin-secondary-soft text-admin-secondary-hover",
  selesai: "bg-green-50 text-green-700",
  dibatalkan: "bg-red-50 text-red-700",
};

const orderStatuses = Object.keys(orderLabels) as StatusPesanan[];
const paymentStatuses = Object.keys(paymentLabels) as StatusPembayaran[];
const ORDER_PAGE_SIZE = 10;

const orderStatusIcons: Record<StatusPesanan, typeof CheckCircle2> = {
  menunggu_konfirmasi: Clock,
  dikonfirmasi: ThumbsUp,
  diproses: PackageCheck,
  dikirim: Truck,
  selesai: CheckCircle2,
  dibatalkan: XCircle,
};

const paymentStatusIcons: Record<StatusPembayaran, typeof CheckCircle2> = {
  belum_dibayar: CreditCard,
  menunggu_verifikasi: BadgeCheck,
  lunas: CheckCircle2,
  ditolak: XCircle,
  dikembalikan: RefreshCw,
};

const orderStatusIconColors: Record<StatusPesanan, string> = {
  menunggu_konfirmasi: "text-amber-600",
  dikonfirmasi: "text-admin-tertiary",
  diproses: "text-admin-primary",
  dikirim: "text-admin-secondary-hover",
  selesai: "text-green-600",
  dibatalkan: "text-red-600",
};

const paymentStatusIconColors: Record<StatusPembayaran, string> = {
  belum_dibayar: "text-amber-600",
  menunggu_verifikasi: "text-admin-tertiary",
  lunas: "text-green-600",
  ditolak: "text-red-600",
  dikembalikan: "text-admin-text-muted",
};

const selectClass =
  "w-full rounded-lg border border-admin-border bg-admin-surface px-3 py-2 text-xs text-admin-text outline-none focus:border-admin-tertiary";

function formatPriceRange(min: string | number, max: string | number | null) {
  const minimum = rupiah(min);
  return max == null
    ? minimum
    : `${minimum} – ${rupiah(max)} (estimasi)`;
}

function escapeHtml(value: unknown) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[character];
  });
}

function buildOrdersPdfHtml(orders: Order[], date: string) {
  const getPaletteColor = (token: string) => {
    const color = getComputedStyle(document.documentElement)
      .getPropertyValue(token)
      .trim();

    if (!color) throw new Error(`Warna palet ${token} tidak ditemukan.`);
    return color;
  };
  const colors = {
    text: getPaletteColor("--palette-admin-text"),
    textMuted: getPaletteColor("--palette-admin-text-muted"),
    primary: getPaletteColor("--palette-admin-primary"),
    neutral: getPaletteColor("--palette-admin-neutral"),
    border: getPaletteColor("--palette-admin-border"),
  };
  const sections = orders
    .map((order) => {
      const rows = order.detail_pesanan
        .map(
          (item) => `
            <tr>
              <td>${escapeHtml(item.nama_produk)}</td>
              <td class="number">${escapeHtml(item.jumlah)}</td>
              <td class="number">${escapeHtml(formatPriceRange(item.harga_satuan, item.harga_satuan_max))}</td>
              <td class="number">${escapeHtml(formatPriceRange(item.subtotal, item.subtotal_max))}</td>
            </tr>
          `
        )
        .join("");

      return `
        <section class="order">
          <div class="order-heading">
            <div>
              <strong>${escapeHtml(order.kode_pesanan)}</strong>
              <span>${escapeHtml(order.nama_pemesan)}</span>
            </div>
            <div class="statuses">
              <span>${escapeHtml(orderLabels[order.status_pesanan])}</span>
              <span>${escapeHtml(paymentLabels[order.status_pembayaran])}</span>
            </div>
          </div>
          <p class="meta">
            ${escapeHtml(order.nama_sekolah || "Instansi tidak diisi")}
            ${order.telepon_pemesan ? ` · ${escapeHtml(order.telepon_pemesan)}` : ""}
            · ${escapeHtml(new Date(order.dibuat_pada).toLocaleString("id-ID"))}
          </p>
          <table>
            <thead>
              <tr><th>Produk</th><th>Jumlah</th><th>Harga Satuan</th><th>Subtotal</th></tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
          <p class="total">Total pesanan: ${escapeHtml(formatPriceRange(order.total_harga, order.total_harga_max))}</p>
          ${order.catatan ? `<p class="note"><strong>Catatan:</strong> ${escapeHtml(order.catatan)}</p>` : ""}
        </section>
      `;
    })
    .join("");

  return `<!doctype html>
    <html lang="id">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Data Pesanan</title>
        <style>
          * { box-sizing: border-box; }
          body { color: ${colors.text}; font: 12px Arial, sans-serif; margin: 24px; }
          h1 { font-size: 22px; margin: 0 0 6px; }
          .report-meta { color: ${colors.textMuted}; margin: 0 0 20px; }
          .toolbar { margin-bottom: 18px; }
          .toolbar button { background: ${colors.primary}; border: 0; border-radius: 6px; color: white; cursor: pointer; padding: 10px 14px; }
          .order { border: 1px solid ${colors.border}; border-radius: 8px; margin-bottom: 16px; padding: 12px; break-inside: avoid; }
          .order-heading { align-items: flex-start; display: flex; justify-content: space-between; gap: 12px; }
          .order-heading strong { color: ${colors.primary}; margin-right: 10px; }
          .statuses { color: ${colors.textMuted}; display: flex; flex-wrap: wrap; gap: 6px; }
          .statuses span { background: ${colors.neutral}; border-radius: 12px; padding: 4px 8px; }
          .meta, .note { color: ${colors.textMuted}; margin: 8px 0; }
          table { border-collapse: collapse; margin-top: 10px; width: 100%; }
          th, td { border: 1px solid ${colors.border}; padding: 7px; text-align: left; }
          th { background: ${colors.neutral}; }
          .number { text-align: right; white-space: nowrap; }
          .total { color: ${colors.primary}; font-size: 14px; font-weight: bold; margin: 10px 0 0; text-align: right; }
          @page { size: A4 landscape; margin: 12mm; }
          @media print {
            body { margin: 0; }
            .toolbar { display: none; }
            thead { display: table-header-group; }
            tr { break-inside: avoid; }
          }
        </style>
      </head>
      <body>
        <div class="toolbar"><button onclick="window.print()">Cetak / Simpan sebagai PDF</button></div>
        <h1>Laporan Data Pesanan</h1>
        <p class="report-meta">Tanggal ekspor: ${escapeHtml(date)} · Jumlah pesanan: ${orders.length}</p>
        ${sections || "<p>Tidak ada pesanan untuk diekspor.</p>"}
        <script>window.addEventListener("load", () => setTimeout(() => window.print(), 500));</script>
      </body>
    </html>
  `;
}

function whatsappLink(phone: string | null, code: string) {
  if (!phone) return "";

  let number = phone.replace(/\D/g, "");

  if (number.startsWith("0")) {
    number = `62${number.slice(1)}`;
  }

  const message = `Halo, saya Admin DapurKita. Saya ingin menghubungi Anda terkait pesanan ${code}.`;

  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

type OrderDetailsModalProps = {
  order: Order;
  updating: boolean;
  onClose: () => void;
  onUpdate: (id: number, changes: StatusUpdate) => Promise<void>;
};

function OrderDetailsModal({
  order,
  updating,
  onClose,
  onUpdate,
}: OrderDetailsModalProps) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  return createPortal(
    <div
      id="order-details-dialog"
      className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-admin-primary/50 p-3 backdrop-blur-[1px] sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-details-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="relative my-auto max-h-[calc(100vh-1.5rem)] w-full max-w-5xl overflow-y-auto rounded-2xl border border-admin-border bg-admin-surface shadow-2xl sm:max-h-[calc(100vh-3rem)]">
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-admin-border-soft bg-admin-surface/95 px-5 py-4 backdrop-blur sm:px-6">
          <div className="min-w-0">
            <span className="inline-block rounded-md bg-admin-tertiary-soft px-2.5 py-1 text-[10px] font-bold tracking-wide text-admin-tertiary">
              {order.kode_pesanan}
            </span>
            <h2
              id="order-details-title"
              className="mt-2 text-lg font-bold text-admin-primary"
            >
              Detail Pesanan
            </h2>
            <p className="mt-1 text-xs text-admin-text-muted">
              Rincian produk, informasi pemesan, dan status pesanan.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail pesanan"
            className="shrink-0 rounded-lg border border-admin-border p-2 text-admin-text-muted transition hover:bg-admin-neutral-muted hover:text-admin-text"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4 p-4 sm:p-6">
          <div className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
            <section className="rounded-xl border border-admin-border p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-admin-border-soft pb-3">
                <div>
                  <h3 className="text-sm font-bold text-admin-text">
                    Rincian Produk
                  </h3>
                  <p className="mt-1 text-xs text-admin-text-muted">
                    Daftar produk dalam pesanan ini
                  </p>
                </div>
                <span className="rounded-full bg-admin-tertiary-soft px-3 py-1 text-xs font-semibold text-admin-tertiary">
                  {order.detail_pesanan.length} jenis produk
                </span>
              </div>

              <div className="mt-4 space-y-3">
                {order.detail_pesanan.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-lg border border-admin-border-soft p-3 sm:p-4"
                  >
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                      <div className="min-w-0">
                        <p className="break-words text-sm font-bold text-admin-text">
                          {item.nama_produk}
                        </p>
                        <div className="mt-2 space-y-1">
                          <p className="text-xs text-admin-text-muted">
                            Jumlah: {item.jumlah} unit
                          </p>
                          <p className="text-xs text-admin-text-muted">
                            Harga satuan:{" "}
                            {formatPriceRange(
                              item.harga_satuan,
                              item.harga_satuan_max
                            )}
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0 sm:text-right">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-admin-text-muted">
                          Subtotal
                        </p>
                        <p className="mt-1 text-sm font-bold text-admin-text">
                          {formatPriceRange(item.subtotal, item.subtotal_max)}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-admin-tertiary-soft p-4">
                <div>
                  <p className="text-xs font-bold text-admin-text">
                    Total Pesanan
                  </p>
                  <p className="mt-1 text-[11px] text-admin-text-muted">
                    Akumulasi seluruh produk yang dipesan
                  </p>
                </div>
                <p className="text-lg font-black text-admin-tertiary">
                  {formatPriceRange(order.total_harga, order.total_harga_max)}
                </p>
              </div>
            </section>

            <section className="rounded-xl border border-admin-border p-4 sm:p-5">
              <div className="border-b border-admin-border-soft pb-3">
                <h3 className="text-sm font-bold text-admin-text">
                  Informasi Pemesan
                </h3>
                <p className="mt-1 text-xs text-admin-text-muted">
                  Identitas dan kontak pelanggan
                </p>
              </div>

              <div className="mt-4 rounded-lg bg-admin-neutral-muted p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-admin-text-muted">
                  Nama Pemesan
                </p>
                <p className="mt-1 break-words text-sm font-bold text-admin-text">
                  {order.nama_pemesan}
                </p>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-admin-border-soft p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-admin-text-muted">
                    Instansi / Sekolah
                  </p>
                  <p className="mt-1 break-words text-sm font-medium text-admin-text">
                    {order.nama_sekolah || "Belum diisi"}
                  </p>
                </div>
                <div className="rounded-lg border border-admin-border-soft p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-admin-text-muted">
                    Nomor Telepon
                  </p>
                  <p className="mt-1 break-words text-sm font-medium text-admin-text">
                    {order.telepon_pemesan || "Belum diisi"}
                  </p>
                </div>
              </div>

              <div className="mt-3 rounded-lg border border-admin-border-soft p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-admin-text-muted">
                  Catatan Pesanan
                </p>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-admin-text">
                  {order.catatan || "Tidak ada catatan dari pemesan."}
                </p>
              </div>

              {order.telepon_pemesan && (
                <a
                  href={whatsappLink(
                    order.telepon_pemesan,
                    order.kode_pesanan
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-admin-whatsapp px-4 py-3 text-sm font-bold text-white transition hover:bg-admin-whatsapp-hover"
                >
                  <MessageCircle size={17} />
                  Hubungi Pemesan melalui WhatsApp
                </a>
              )}
            </section>
          </div>

          <section className="rounded-xl border border-admin-border p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-admin-border-soft pb-3">
              <div>
                <h3 className="text-sm font-bold text-admin-text">
                  Pengaturan Status Pesanan
                </h3>
                <p className="mt-1 text-xs text-admin-text-muted">
                  Perubahan status akan langsung disimpan setelah dipilih.
                </p>
              </div>
              {updating && (
                <span className="text-xs font-medium text-admin-tertiary">
                  Menyimpan perubahan...
                </span>
              )}
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div>
                <label
                  htmlFor="modal-payment-status"
                  className="mb-2 block text-xs font-bold text-admin-text"
                >
                  Status Pembayaran
                </label>
                <select
                  id="modal-payment-status"
                  className={selectClass}
                  value={order.status_pembayaran}
                  disabled={updating}
                  onChange={(event) =>
                    void onUpdate(order.id, {
                      status_pembayaran: event.target.value as StatusPembayaran,
                    })
                  }
                >
                  {Object.entries(paymentLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="modal-order-status"
                  className="mb-2 block text-xs font-bold text-admin-text"
                >
                  Status Proses Pesanan
                </label>
                <select
                  id="modal-order-status"
                  className={selectClass}
                  value={order.status_pesanan}
                  disabled={updating}
                  onChange={(event) =>
                    void onUpdate(order.id, {
                      status_pesanan: event.target.value as StatusPesanan,
                    })
                  }
                >
                  {Object.entries(orderLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersPage, setOrdersPage] = useState(1);
  const [query, setQuery] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState<
    "all" | StatusPesanan
  >("all");
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<
    "all" | StatusPembayaran
  >("all");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [exportError, setExportError] = useState("");
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [exportOrderStatus, setExportOrderStatus] =
    useState<"all" | StatusPesanan>("all");
  const [exportPaymentStatus, setExportPaymentStatus] =
    useState<"all" | StatusPembayaran>("all");
  const [exportFormat, setExportFormat] =
    useState<"xlsx" | "csv" | "pdf">("xlsx");
  const [updatingOrder, setUpdatingOrder] = useState<number | null>(null);
  const closeOrderDetails = useCallback(() => setSelectedOrderId(null), []);

  const load = useCallback(async (search: string) => {
    setLoading(true);
    setError("");
    setOrdersPage(1);

    try {
      const result = await api<{ pesanan: Order[] }>(
        `/api/pesanan${search ? `?q=${encodeURIComponent(search)}` : ""}`
      );

      setOrders(result.pesanan);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load("");
  }, [load]);

  useEffect(() => {
    if (!exportDialogOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setExportDialogOpen(false);
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [exportDialogOpen]);

  async function updateStatus(id: number, changes: StatusUpdate) {
    setUpdatingOrder(id);
    setError("");
    setMessage("");

    try {
      const result = await api<{ pesanan: Order }>(
        `/api/pesanan/${id}`,
        {
          method: "PUT",
          body: JSON.stringify(changes),
        }
      );

      setOrders((current) =>
        current.map((order) =>
          order.id === id
            ? { ...order, ...result.pesanan }
            : order
        )
      );

      setMessage(
        `Status pesanan ${result.pesanan.kode_pesanan} berhasil diperbarui.`
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUpdatingOrder(null);
    }
  }

  const totalItems = orders.reduce(
    (total, order) => total + order.detail_pesanan.length,
    0
  );

  const orderStatusCounts = orderStatuses.map((status) => ({
    status,
    count: orders.filter((order) => order.status_pesanan === status).length,
  }));
  const paymentStatusCounts = paymentStatuses.map((status) => ({
    status,
    count: orders.filter((order) => order.status_pembayaran === status).length,
  }));
  const filteredOrders = orders.filter((order) => {
    const matchesOrderStatus =
      orderStatusFilter === "all" ||
      order.status_pesanan === orderStatusFilter;
    const matchesPaymentStatus =
      paymentStatusFilter === "all" ||
      order.status_pembayaran === paymentStatusFilter;

    return matchesOrderStatus && matchesPaymentStatus;
  });
  const totalOrderPages = Math.max(
    1,
    Math.ceil(filteredOrders.length / ORDER_PAGE_SIZE)
  );
  const currentOrdersPage = Math.min(ordersPage, totalOrderPages);
  const visibleOrders = filteredOrders.slice(
    (currentOrdersPage - 1) * ORDER_PAGE_SIZE,
    currentOrdersPage * ORDER_PAGE_SIZE
  );

  const exportableOrders = orders.filter((order) => {
    const matchesOrderStatus =
      exportOrderStatus === "all" ||
      order.status_pesanan === exportOrderStatus;
    const matchesPaymentStatus =
      exportPaymentStatus === "all" ||
      order.status_pembayaran === exportPaymentStatus;

    return matchesOrderStatus && matchesPaymentStatus;
  });

  function openExportDialog() {
    setExportOrderStatus(orderStatusFilter);
    setExportPaymentStatus(paymentStatusFilter);
    setExportFormat("xlsx");
    setExportError("");
    setExportDialogOpen(true);
  }

  async function downloadOrders() {
    if (!exportableOrders.length) return;

    setExporting(true);
    setExportError("");
    setMessage("");
    let printWindow: Window | null = null;

    try {
      const date = new Date().toISOString().slice(0, 10);
      if (exportFormat === "pdf") {
        printWindow = window.open("", "_blank");
        if (!printWindow) {
          throw new Error(
            "Jendela cetak diblokir browser. Izinkan pop-up untuk menyimpan PDF."
          );
        }

        printWindow.document.open();
        printWindow.document.write(buildOrdersPdfHtml(exportableOrders, date));
        printWindow.document.close();
      } else {
        const XLSX = await import("xlsx");
        const orderRows = exportableOrders.map((order) => ({
          "Kode Pesanan": order.kode_pesanan,
          "Tanggal Pesanan": new Date(order.dibuat_pada).toLocaleString("id-ID"),
          "Nama Pemesan": order.nama_pemesan,
          "Instansi / Sekolah": order.nama_sekolah || "",
          "Nomor Telepon": order.telepon_pemesan || "",
          "Status Pesanan": orderLabels[order.status_pesanan],
          "Status Pembayaran": paymentLabels[order.status_pembayaran],
          "Total Minimum": Number(order.total_harga),
          "Total Maksimum":
            order.total_harga_max == null
              ? ""
              : Number(order.total_harga_max),
          Catatan: order.catatan || "",
        }));
        const productRows = exportableOrders.flatMap((order) =>
          order.detail_pesanan.map((item) => ({
            "Kode Pesanan": order.kode_pesanan,
            "Nama Pemesan": order.nama_pemesan,
            "Instansi / Sekolah": order.nama_sekolah || "",
            "Nomor Telepon": order.telepon_pemesan || "",
            "Tanggal Pesanan": new Date(order.dibuat_pada).toLocaleString("id-ID"),
            "Status Pesanan": orderLabels[order.status_pesanan],
            "Status Pembayaran": paymentLabels[order.status_pembayaran],
            "Nama Produk": item.nama_produk,
            Jumlah: item.jumlah,
            "Harga Satuan Minimum": Number(item.harga_satuan),
            "Harga Satuan Maksimum":
              item.harga_satuan_max == null
                ? ""
                : Number(item.harga_satuan_max),
            "Subtotal Minimum": Number(item.subtotal),
            "Subtotal Maksimum":
              item.subtotal_max == null ? "" : Number(item.subtotal_max),
          }))
        );

        if (exportFormat === "xlsx") {
          const workbook = XLSX.utils.book_new();
          XLSX.utils.book_append_sheet(
            workbook,
            XLSX.utils.json_to_sheet(orderRows),
            "Pesanan"
          );
          XLSX.utils.book_append_sheet(
            workbook,
            XLSX.utils.json_to_sheet(productRows),
            "Rincian Produk"
          );
          XLSX.writeFile(workbook, `data-pesanan-${date}.xlsx`);
        } else {
          const csvRows = exportableOrders.flatMap((order) =>
            (order.detail_pesanan.length ? order.detail_pesanan : [null]).map(
              (item) => ({
                "Kode Pesanan": order.kode_pesanan,
                "Tanggal Pesanan": new Date(order.dibuat_pada).toLocaleString("id-ID"),
                "Nama Pemesan": order.nama_pemesan,
                "Instansi / Sekolah": order.nama_sekolah || "",
                "Nomor Telepon": order.telepon_pemesan || "",
                "Status Pesanan": orderLabels[order.status_pesanan],
                "Status Pembayaran": paymentLabels[order.status_pembayaran],
                "Total Minimum": Number(order.total_harga),
                "Total Maksimum":
                  order.total_harga_max == null
                    ? ""
                    : Number(order.total_harga_max),
                "Nama Produk": item?.nama_produk || "",
                Jumlah: item?.jumlah ?? "",
                "Harga Satuan Minimum":
                  item == null ? "" : Number(item.harga_satuan),
                "Harga Satuan Maksimum":
                  item?.harga_satuan_max == null
                    ? ""
                    : Number(item.harga_satuan_max),
                "Subtotal Minimum": item == null ? "" : Number(item.subtotal),
                "Subtotal Maksimum":
                  item?.subtotal_max == null ? "" : Number(item.subtotal_max),
                Catatan: order.catatan || "",
              })
            )
          );
          const csv = XLSX.utils.sheet_to_csv(
            XLSX.utils.json_to_sheet(csvRows)
          );
          const url = URL.createObjectURL(
            new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" })
          );
          const link = document.createElement("a");
          link.href = url;
          link.download = `data-pesanan-${date}.csv`;
          document.body.appendChild(link);
          link.click();
          link.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
      }

      setMessage(
        exportFormat === "pdf"
          ? `Laporan ${exportableOrders.length} pesanan dibuka untuk dicetak atau disimpan sebagai PDF.`
          : `Berhasil mengekspor ${exportableOrders.length} pesanan ke ${exportFormat.toUpperCase()}.`
      );
      setExportDialogOpen(false);
    } catch (e) {
      printWindow?.close();
      setExportError((e as Error).message);
    } finally {
      setExporting(false);
    }
  }

  function applyOrderStatusFilter(status: "all" | StatusPesanan) {
    setOrderStatusFilter(status);
    setPaymentStatusFilter("all");
    setOrdersPage(1);
    setSelectedOrderId(null);
  }

  function applyPaymentStatusFilter(status: "all" | StatusPembayaran) {
    setOrderStatusFilter("all");
    setPaymentStatusFilter(status);
    setOrdersPage(1);
    setSelectedOrderId(null);
  }

  return (
    <div className="min-h-screen space-y-4 bg-admin-neutral p-3 sm:p-4 lg:p-5">

      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-admin-text">
            Jumlah per Status Pesanan
          </h3>
          <p className="text-[10px] text-admin-text-muted">
            Klik kotak untuk memfilter daftar pesanan.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
          {orderStatusCounts.map(({ status, count }) => {
            const active =
              orderStatusFilter === status &&
              paymentStatusFilter === "all";
            const StatusIcon = orderStatusIcons[status];

            return (
              <button
                key={status}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  applyOrderStatusFilter(active ? "all" : status)
                }
                className={`min-w-0 rounded-lg border bg-admin-surface p-2.5 text-left transition ${
                  active
                    ? "border-admin-tertiary ring-1 ring-admin-tertiary/15"
                    : "border-admin-border hover:border-admin-tertiary/50"
                }`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className={`truncate rounded-md px-2 py-1 text-[9px] font-bold ${orderColors[status]}`}>
                    {orderLabels[status]}
                  </span>
                  <StatusIcon
                    size={14}
                    className={`shrink-0 ${orderStatusIconColors[status]}`}
                    aria-hidden="true"
                  />
                </span>
                <span className="mt-1.5 block text-lg font-black leading-5 text-admin-primary">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-admin-text">
            Jumlah per Status Pembayaran
          </h3>
          <p className="text-[10px] text-admin-text-muted">
            Jumlah dihitung dari pesanan terbaru yang sedang ditampilkan.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {paymentStatusCounts.map(({ status, count }) => {
            const active =
              paymentStatusFilter === status &&
              orderStatusFilter === "all";
            const StatusIcon = paymentStatusIcons[status];

            return (
              <button
                key={status}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  applyPaymentStatusFilter(active ? "all" : status)
                }
                className={`min-w-0 rounded-lg border bg-admin-surface p-2.5 text-left transition ${
                  active
                    ? "border-admin-tertiary ring-1 ring-admin-tertiary/15"
                    : "border-admin-border hover:border-admin-tertiary/50"
                }`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className={`truncate rounded-md px-2 py-1 text-[9px] font-bold ${paymentColors[status]}`}>
                    {paymentLabels[status]}
                  </span>
                  <StatusIcon
                    size={14}
                    className={`shrink-0 ${paymentStatusIconColors[status]}`}
                    aria-hidden="true"
                  />
                </span>
                <span className="mt-1.5 block text-lg font-black leading-5 text-admin-primary">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* NOTIFICATION */}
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

      <section className="flex flex-col gap-3 rounded-xl border border-admin-border bg-admin-surface p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:px-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-admin-primary-soft text-admin-primary">
            <FileSpreadsheet size={18} />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-bold text-admin-text">
              Export Data Pesanan / Rekap
            </h3>
            <p className="mt-0.5 text-[10px] text-admin-text-muted">
              Ekspor pesanan dan rincian produk sesuai pencarian dan filter (maks. 200).
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-3 sm:flex-col sm:items-end sm:gap-1">
          <button
            type="button"
            onClick={openExportDialog}
            disabled={loading || exporting}
            className="inline-flex min-h-9 items-center justify-center gap-2 rounded-lg bg-admin-primary px-3 py-2 text-[10px] font-semibold text-white transition hover:bg-admin-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileSpreadsheet size={14} />
            Atur Export
          </button>
          <span className="text-[9px] text-admin-text-muted">
            .xlsx · .csv · PDF · {filteredOrders.length} pesanan
          </span>
        </div>
      </section>

      {/* ORDER TABLE */}
      <section className="card overflow-hidden border border-admin-border bg-admin-surface shadow-sm">
        <div className="flex flex-col gap-2 border-b border-admin-border-soft px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h3 className="flex flex-wrap items-center gap-2 text-sm font-bold text-admin-text">
              Daftar Pesanan
              <span className="rounded-full bg-admin-neutral px-2 py-0.5 text-[9px] font-semibold text-admin-text-muted">
                Menampilkan {filteredOrders.length} dari {orders.length}
              </span>
            </h3>
            <p className="mt-1 text-[10px] text-admin-text-muted">
              Rincian dari {totalItems} produk pada {orders.length} pesanan terbaru.
            </p>
          </div>
          <p className="text-[10px] text-admin-text-muted">
            Klik tombol detail untuk melihat informasi pesanan.
          </p>
        </div>

        <form
          className="flex flex-wrap items-end gap-2 border-b border-admin-border-soft bg-admin-neutral-muted/70 p-3 sm:px-4"
          onSubmit={(e) => {
            e.preventDefault();
            void load(query);
            setSelectedOrderId(null);
          }}
        >
          <label className="relative block w-full sm:max-w-64 sm:flex-1">
            <Search
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-admin-text-muted"
            />
            <input
              className="field field-with-icon py-2 text-[11px]"
              placeholder="Cari kode pesanan atau nama pemesan..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>

          <label className="block min-w-40 flex-1 text-[9px] font-semibold text-admin-text-muted sm:flex-none">
            Status Pesanan
            <select
              className={`${selectClass} mt-1`}
              value={orderStatusFilter}
              onChange={(event) => {
                setOrderStatusFilter(event.target.value as "all" | StatusPesanan);
                setOrdersPage(1);
                setSelectedOrderId(null);
              }}
            >
              <option value="all">Semua Status Pesanan</option>
              {Object.entries(orderLabels).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>

          <label className="block min-w-40 flex-1 text-[9px] font-semibold text-admin-text-muted sm:flex-none">
            Status Pembayaran
            <select
              className={`${selectClass} mt-1`}
              value={paymentStatusFilter}
              onChange={(event) => {
                setPaymentStatusFilter(
                  event.target.value as "all" | StatusPembayaran
                );
                setOrdersPage(1);
                setSelectedOrderId(null);
              }}
            >
              <option value="all">Semua Status Pembayaran</option>
              {Object.entries(paymentLabels).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>

          <button
            type="submit"
            disabled={loading}
            className="btn-primary min-h-9 gap-1.5 px-3 py-2 text-[10px]"
          >
            <Search size={13} />
            Cari
          </button>
          <ResetSearchButton
            onReset={() => {
              setQuery("");
              setOrderStatusFilter("all");
              setPaymentStatusFilter("all");
              setSelectedOrderId(null);
              void load("");
            }}
            disabled={
              loading ||
              (!query.trim() &&
                orderStatusFilter === "all" &&
                paymentStatusFilter === "all")
            }
            className="text-[10px]"
          />
        </form>

        <div className="overflow-x-auto px-3 sm:px-4">
          <table className="w-full min-w-[960px] table-fixed border-collapse text-left text-sm">
            <colgroup>
              <col className="w-[14%]" />
              <col className="w-[18%]" />
              <col className="w-[14%]" />
              <col className="w-[13%]" />
              <col className="w-[16%]" />
              <col className="w-[13%]" />
              <col className="w-[12%]" />
            </colgroup>
            <thead className="bg-admin-neutral-muted text-[10px] font-bold uppercase tracking-wider text-admin-text-muted">
              <tr className="border-b border-admin-border-soft">
                <th className="px-3 py-3">Kode Pesanan</th>
                <th className="px-3 py-3">Pemesan</th>
                <th className="px-3 py-3">Total Pesanan</th>
                <th className="px-3 py-3">Pembayaran</th>
                <th className="px-3 py-3">Status Pesanan</th>
                <th className="px-3 py-3">Tanggal</th>
                <th className="px-3 py-3 text-right">Aksi</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-admin-border-soft">
              {visibleOrders.map((order) => (
                <Fragment key={order.id}>
                  <tr className="transition-colors hover:bg-admin-neutral-muted/80">
                    <td className="px-3 py-2.5">
                      <span className="inline-block whitespace-nowrap rounded-md bg-admin-tertiary-soft px-2 py-1 text-[10px] font-bold tracking-wide text-admin-tertiary">
                        {order.kode_pesanan}
                      </span>
                    </td>

                    <td className="px-3 py-2.5">
                      <p className="truncate text-xs font-bold text-admin-text">
                        {order.nama_pemesan}
                      </p>
                      <small className="mt-0.5 block truncate text-[10px] text-admin-text-muted">
                        {order.nama_sekolah || "—"}
                      </small>
                    </td>

                    <td className="px-3 py-2.5">
                      <span className="block whitespace-normal text-[11px] font-extrabold leading-4 text-admin-primary">
                        {formatPriceRange(order.total_harga, order.total_harga_max)}
                      </span>
                    </td>

                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-block max-w-full rounded-full px-2 py-1 text-[9px] font-bold leading-tight ${paymentColors[order.status_pembayaran]}`}
                      >
                        {paymentLabels[order.status_pembayaran]}
                      </span>
                    </td>

                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-block max-w-full rounded-full px-2 py-1 text-[9px] font-bold leading-tight ${orderColors[order.status_pesanan]}`}
                      >
                        {orderLabels[order.status_pesanan]}
                      </span>
                    </td>

                    <td className="px-3 py-2.5">
                      <p className="whitespace-nowrap text-[10px] font-medium text-admin-text">
                        {new Date(order.dibuat_pada).toLocaleDateString("id-ID", {
                          dateStyle: "medium",
                        })}
                      </p>
                      <p className="mt-0.5 whitespace-nowrap text-[9px] text-admin-text-muted">
                        {new Date(order.dibuat_pada).toLocaleTimeString("id-ID", {
                          timeStyle: "short",
                        })}
                      </p>
                    </td>

                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        aria-haspopup="dialog"
                        aria-controls="order-details-dialog"
                        aria-label={`Detail pesanan ${order.kode_pesanan}`}
                        title="Lihat detail pesanan"
                        onClick={() => setSelectedOrderId(order.id)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-admin-border bg-admin-surface text-admin-text-muted transition hover:border-admin-secondary hover:bg-admin-tertiary-soft hover:text-admin-tertiary"
                      >
                        <Eye size={14} />
                      </button>
                    </td>
                  </tr>

                  {selectedOrderId === order.id && (
                    <OrderDetailsModal
                      order={order}
                      updating={updatingOrder === order.id}
                      onClose={closeOrderDetails}
                      onUpdate={updateStatus}
                    />
                  )}
                </Fragment>
              ))}

              {!filteredOrders.length && (
                <tr>
                  <td
                    colSpan={7}
                    className="p-12 text-center"
                  >
                    <div className="mx-auto flex max-w-sm flex-col items-center">
                      <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-admin-neutral text-admin-text-muted">
                        {loading ? (
                          <RefreshCw size={20} className="animate-spin" />
                        ) : (
                          <Package size={21} />
                        )}
                      </span>
                      <p className="text-sm font-semibold text-admin-text">
                        {loading
                          ? "Memuat pesanan..."
                          : orders.length
                            ? "Tidak ada pesanan yang cocok dengan filter."
                            : "Belum ada pesanan."}
                      </p>
                      {!loading && orders.length > 0 && (
                        <p className="mt-1 text-xs text-admin-text-muted">
                          Coba ubah status pesanan, pembayaran, atau pencarian.
                        </p>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          currentPage={currentOrdersPage}
          pageSize={ORDER_PAGE_SIZE}
          totalItems={filteredOrders.length}
          itemsOnPage={visibleOrders.length}
          itemLabel="pesanan"
          isLoading={loading}
          onPageChange={(page) => {
            setOrdersPage(page);
            setSelectedOrderId(null);
          }}
          className="border-t border-admin-border-soft bg-admin-neutral-muted/60 px-4 py-3"
        />
      </section>

      {exportDialogOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-admin-primary/45 p-3 backdrop-blur-[1px] sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="order-export-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !exporting) {
              setExportDialogOpen(false);
            }
          }}
        >
          <div className="relative my-auto w-full max-w-2xl rounded-xl border border-admin-border bg-admin-surface p-5 shadow-2xl sm:p-6">
            <div className="mb-5 flex items-start justify-between gap-3">
              <div>
                <h2
                  id="order-export-title"
                  className="text-lg font-bold text-admin-text"
                >
                  Pengaturan Export Pesanan
                </h2>
                <p className="mt-1 text-xs text-admin-text-muted">
                  Pilih status dan format data yang ingin diunduh.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExportDialogOpen(false)}
                disabled={exporting}
                aria-label="Tutup pengaturan export pesanan"
                className="rounded-md p-2 text-admin-text-muted transition hover:bg-admin-primary-soft disabled:opacity-50"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-bold text-admin-text">
                Status Pesanan
                <select
                  className={`${selectClass} mt-2`}
                  value={exportOrderStatus}
                  disabled={exporting}
                  onChange={(event) =>
                    setExportOrderStatus(
                      event.target.value as "all" | StatusPesanan
                    )
                  }
                >
                  <option value="all">Semua Status Pesanan</option>
                  {Object.entries(orderLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-bold text-admin-text">
                Status Pembayaran
                <select
                  className={`${selectClass} mt-2`}
                  value={exportPaymentStatus}
                  disabled={exporting}
                  onChange={(event) =>
                    setExportPaymentStatus(
                      event.target.value as "all" | StatusPembayaran
                    )
                  }
                >
                  <option value="all">Semua Status Pembayaran</option>
                  {Object.entries(paymentLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-bold text-admin-text sm:col-span-2">
                Format File
                <select
                  className={`${selectClass} mt-2`}
                  value={exportFormat}
                  disabled={exporting}
                  onChange={(event) =>
                    setExportFormat(
                      event.target.value as "xlsx" | "csv" | "pdf"
                    )
                  }
                >
                  <option value="xlsx">Excel (.xlsx)</option>
                  <option value="csv">CSV (.csv)</option>
                  <option value="pdf">PDF (Cetak / Simpan sebagai PDF)</option>
                </select>
              </label>
            </div>

            {exportError && (
              <p
                role="alert"
                className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700"
              >
                {exportError}
              </p>
            )}

            <div className="mt-6 flex flex-col gap-3 border-t border-admin-border-soft pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-admin-text-muted">
                {exportableOrders.length} pesanan akan diekspor.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setExportDialogOpen(false)}
                  disabled={exporting}
                  className="rounded-md bg-admin-primary-soft px-4 py-3 text-xs font-bold text-admin-text transition hover:bg-admin-primary-soft disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => void downloadOrders()}
                  disabled={exporting || exportableOrders.length === 0}
                  className="inline-flex items-center gap-2 rounded-md bg-admin-primary px-4 py-3 text-xs font-bold text-white transition hover:bg-admin-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Download size={15} />
                  {exporting ? "Menyiapkan..." : "Unduh Data"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

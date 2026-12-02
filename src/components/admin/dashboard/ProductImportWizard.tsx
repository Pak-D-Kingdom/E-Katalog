"use client";

import { useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  CircleAlert,
  Database,
  Download,
  FileSpreadsheet,
  Info,
  Loader2,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import * as XLSX from "xlsx";
import Swal from "sweetalert2";

const SHEET_CATEGORY = "__sheet__";
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const PRODUCT_CATEGORIES = [
  "Bahan Baku",
  "Bahan Baku & Food Supplies",
  "Peralatan",
  "Peralatan Dapur",
  "Perizinan",
  "Perizinan & Legalitas",
  "Perawatan",
  "Perawatan & Maintenance",
];
const PRODUCT_CATEGORY_GROUPS = [
  ["Bahan Baku", "Bahan Baku & Food Supplies"],
  ["Peralatan", "Peralatan Dapur"],
  ["Perizinan", "Perizinan & Legalitas"],
  ["Perawatan", "Perawatan & Maintenance"],
];

type MappingKey =
  | "sku"
  | "name"
  | "category"
  | "subcategory"
  | "priceType"
  | "fixedPrice"
  | "priceMin"
  | "priceMax"
  | "unit"
  | "stock"
  | "description"
  | "photo"
  | "availability";

type ImportMapping = Record<MappingKey, string>;
type ParsedRow = {
  sheetName: string;
  rowNumber: number;
  values: Record<string, unknown>;
};
type ParsedWorkbook = {
  headers: string[];
  rows: ParsedRow[];
};
type ExistingProductPreview = {
  kode_produk: string;
  nama_produk: string;
  nama_kategori: string;
  jenis_harga: string;
  harga: number | string | null;
  harga_min: number | string | null;
  harga_max: number | string | null;
};
type ValidatedRow = {
  row: ParsedRow;
  name: string;
  sku: string;
  category: string;
  priceLabel: string;
  estimatedValue: number;
  issues: string[];
};
type ExistingProductMatchMethod = "sku" | "category" | "name" | "ambiguous";
type ExistingProductMatch = {
  method: ExistingProductMatchMethod;
  product: ExistingProductPreview | null;
};
type PreviewEntry = {
  item: ValidatedRow;
  match: ExistingProductMatch | null;
};
type ProductFieldChange = {
  sheet: string;
  rowNumber: number;
  sku: string;
  name: string;
  before: string;
  after: string;
};
type ImportResult = {
  total: number;
  berhasil: number;
  produkBaru?: number;
  dataBerubah?: number;
  dilewati?: number;
  gagal: number;
  detailGagal?: Array<{
    sheet?: string;
    baris: number;
    nama?: string;
    pesan: string;
  }>;
  detailGagalTerpotong?: boolean;
};

const mappingFields: Array<{
  key: MappingKey;
  label: string;
  description: string;
  aliases: string[];
  required?: boolean;
}> = [
  {
    key: "sku",
    label: "SKU / Kode Produk",
    description: "Kosongkan bila SKU ingin dibuat otomatis.",
    aliases: ["Kode SKU", "Kode Produk", "SKU", "Product Code", "Item Code"],
  },
  {
    key: "name",
    label: "Nama Resmi Produk",
    description: "Wajib diisi untuk setiap baris produk.",
    aliases: ["Nama Barang", "Nama Produk", "Nama Produk / Layanan", "Product Name", "Item Name"],
    required: true,
  },
  {
    key: "category",
    label: "Kategori Utama B2B",
    description: "Bisa diambil dari kolom atau nama sheet kategori.",
    aliases: ["Kategori", "Kategori Produk", "Category"],
    required: true,
  },
  {
    key: "subcategory",
    label: "Subkategori Terdaftar",
    description: "Opsional; subkategori baru akan dibuat bila belum ada.",
    aliases: ["Subkategori", "Sub Kategori", "Subcategory"],
  },
  {
    key: "priceType",
    label: "Jenis Harga",
    description: "Isi tetap atau rentang; dapat dideteksi otomatis.",
    aliases: ["Jenis Harga", "Tipe Harga", "Price Type"],
  },
  {
    key: "fixedPrice",
    label: "Harga Satuan B2B (Rp)",
    description: "Pemetaan untuk produk dengan harga tetap.",
    aliases: ["Harga Tetap (IDR)", "Harga Jual", "Harga Satuan", "Harga", "Price"],
  },
  {
    key: "priceMin",
    label: "Harga Minimum (Rp)",
    description: "Wajib untuk harga rentang.",
    aliases: ["Harga Minimal (IDR)", "Harga Minimal", "Harga Minimum", "Harga Min", "Price Min"],
  },
  {
    key: "priceMax",
    label: "Harga Maksimum (Rp)",
    description: "Wajib untuk harga rentang.",
    aliases: ["Harga Maksimal (IDR)", "Harga Maksimal", "Harga Maksimum", "Harga Max", "Price Max"],
  },
  {
    key: "unit",
    label: "Satuan Unit Baku (UOM)",
    description: "Contoh: kg, unit, karton, atau layanan.",
    aliases: ["Satuan Produk", "Satuan", "Unit", "UOM"],
  },
  {
    key: "stock",
    label: "Stok Awal Gudang",
    description: "Opsional; gunakan bilangan bulat nol atau lebih.",
    aliases: ["Stok", "Stok Awal", "Jumlah Barang", "Stock"],
  },
  {
    key: "description",
    label: "Spesifikasi & Deskripsi",
    description: "Deskripsi teknis produk atau layanan.",
    aliases: ["Deskripsi Lengkap", "Deskripsi Produk", "Deskripsi", "Spesifikasi", "Description"],
  },
  {
    key: "photo",
    label: "URL Foto",
    description: "Opsional; gunakan tautan gambar yang dapat diakses.",
    aliases: ["Foto URL", "URL Foto", "Foto", "Image URL"],
  },
  {
    key: "availability",
    label: "Status Ketersediaan",
    description: "Gunakan TRUE/FALSE atau Aktif/Nonaktif.",
    aliases: ["Tersedia", "Status", "Availability"],
  },
];

const visibleMappingFields = mappingFields.filter(
  (field) => field.key !== "stock" && field.key !== "availability"
);

const emptyMapping: ImportMapping = {
  sku: "",
  name: "",
  category: "",
  subcategory: "",
  priceType: "",
  fixedPrice: "",
  priceMin: "",
  priceMax: "",
  unit: "",
  stock: "",
  description: "",
  photo: "",
  availability: "",
};

const templateFields: Array<{ key: MappingKey; header: string }> = [
  { key: "name", header: "Nama Barang" },
  { key: "sku", header: "Kode SKU" },
  { key: "category", header: "Kategori" },
  { key: "subcategory", header: "Subkategori" },
  { key: "priceType", header: "Jenis Harga" },
  { key: "fixedPrice", header: "Harga Tetap (IDR)" },
  { key: "priceMin", header: "Harga Minimal (IDR)" },
  { key: "priceMax", header: "Harga Maksimal (IDR)" },
  { key: "unit", header: "Satuan Produk" },
  { key: "stock", header: "Stok" },
  { key: "description", header: "Deskripsi Lengkap" },
  { key: "photo", header: "Foto URL" },
  { key: "availability", header: "Tersedia" },
];

function normalizeHeader(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function normalizeText(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function normalizeProductCategory(value: string): string {
  const normalized = normalizeText(value);
  const group = PRODUCT_CATEGORY_GROUPS.find((aliases) =>
    aliases.some((alias) => normalizeText(alias) === normalized)
  );
  return group ? normalizeText(group[0]) : normalized;
}

function findExistingProductMatch(
  row: ValidatedRow,
  products: ExistingProductPreview[]
): ExistingProductMatch | null {
  const sku = row.sku.trim().toLowerCase();
  const skuMatch = sku
    ? products.find((product) => product.kode_produk.trim().toLowerCase() === sku)
    : undefined;
  if (skuMatch) {
    return { method: "sku", product: skuMatch };
  }

  const name = normalizeText(row.name);
  if (!name) return null;

  const sameName = products.filter(
    (product) => normalizeText(product.nama_produk) === name
  );
  const category = normalizeProductCategory(row.category || row.row.sheetName);
  const sameCategory = sameName.filter(
    (product) => normalizeProductCategory(product.nama_kategori) === category
  );

  if (sameCategory.length === 1) {
    return { method: "category", product: sameCategory[0] };
  }
  if (sameCategory.length > 1 || sameName.length > 1) {
    return { method: "ambiguous", product: null };
  }
  return sameName.length === 1
    ? { method: "name", product: sameName[0] }
    : null;
}

function isKnownCategorySheet(sheetName: string): boolean {
  return PRODUCT_CATEGORIES.some(
    (category) => normalizeText(category) === normalizeText(sheetName)
  );
}

function isKnownHeader(value: string): boolean {
  const normalized = normalizeHeader(value);
  return mappingFields.some((field) =>
    field.aliases.some((alias) => normalizeHeader(alias) === normalized)
  );
}

function detectMapping(headers: string[], rows: ParsedRow[]): ImportMapping {
  const mapping = { ...emptyMapping };

  for (const field of mappingFields) {
    const header = headers.find((candidate) =>
      field.aliases.some(
        (alias) => normalizeHeader(alias) === normalizeHeader(candidate)
      )
    );
    if (header) mapping[field.key] = header;
  }

  if (
    !mapping.category &&
    rows.length > 0 &&
    rows.every((row) => isKnownCategorySheet(row.sheetName))
  ) {
    mapping.category = SHEET_CATEGORY;
  }

  return mapping;
}

function parseWorkbook(buffer: ArrayBuffer): ParsedWorkbook {
  const workbook = XLSX.read(buffer, { type: "array" });
  if (workbook.SheetNames.length === 0) {
    throw new Error("File tidak memiliki sheet yang dapat dibaca.");
  }

  const headers = new Set<string>();
  const rows: ParsedRow[] = [];

  for (const sheetName of workbook.SheetNames) {
    if (normalizeHeader(sheetName) === "panduanimport") continue;
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;

    const values = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: "",
      blankrows: true,
    });
    const headerIndex = values.findIndex(
      (row, index) =>
        index < 10 &&
        row.filter((value) => isKnownHeader(String(value ?? "").trim()))
          .length >= 2
    );

    if (headerIndex < 0) continue;

    const sheetHeaders = (values[headerIndex] ?? []).map((value) =>
      String(value ?? "").trim()
    );
    sheetHeaders.forEach((header) => {
      if (header) headers.add(header);
    });

    for (let index = headerIndex + 1; index < values.length; index++) {
      const sourceValues = values[index] ?? [];
      const rowValues: Record<string, unknown> = {};
      sheetHeaders.forEach((header, columnIndex) => {
        if (header) rowValues[header] = sourceValues[columnIndex] ?? "";
      });

      const hasData = Object.values(rowValues).some(
        (value) => String(value ?? "").trim() !== ""
      );
      if (hasData) {
        rows.push({
          sheetName,
          rowNumber: index + 1,
          values: rowValues,
        });
      }
    }
  }

  if (headers.size === 0 || rows.length === 0) {
    throw new Error(
      "Header atau baris produk tidak ditemukan. Pastikan file memiliki kolom nama produk, SKU, atau kategori."
    );
  }

  return { headers: Array.from(headers), rows };
}

function parsePrice(value: unknown): number | null {
  if (value === null || value === undefined || String(value).trim() === "") {
    return null;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }

  let text = String(value)
    .trim()
    .replace(/^rp\.?\s*/i, "")
    .replace(/\s/g, "")
    .replace(/[^\d,.-]/g, "");
  if (!text) return null;

  const lastComma = text.lastIndexOf(",");
  const lastDot = text.lastIndexOf(".");
  if (lastComma !== -1 && lastDot !== -1) {
    text =
      lastComma > lastDot
        ? text.replace(/\./g, "").replace(",", ".")
        : text.replace(/,/g, "");
  } else if (lastComma !== -1) {
    const parts = text.split(",");
    const lastPart = parts[parts.length - 1];
    text =
      parts.length > 2 || lastPart.length === 3
        ? text.replace(/,/g, "")
        : text.replace(",", ".");
  } else if (lastDot !== -1) {
    const parts = text.split(".");
    if (parts.length > 2 || parts[parts.length - 1].length === 3) {
      text = text.replace(/\./g, "");
    }
  }

  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}

function getMappedRawValue(
  row: ParsedRow,
  field: MappingKey,
  mapping: ImportMapping
): unknown {
  const source = mapping[field];
  if (!source) return "";
  if (field === "category" && source === SHEET_CATEGORY) {
    return row.sheetName;
  }
  const value = row.values[source] ?? "";
  if (
    field === "category" &&
    String(value).trim() === "" &&
    isKnownCategorySheet(row.sheetName)
  ) {
    return row.sheetName;
  }
  return value;
}

function getMappedText(
  row: ParsedRow,
  field: MappingKey,
  mapping: ImportMapping
): string {
  return String(getMappedRawValue(row, field, mapping) ?? "").trim();
}

function formatPreviewCell(value: unknown): string {
  if (value === null || value === undefined || String(value).trim() === "") {
    return "-";
  }
  return String(value);
}

function formatRupiah(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

function getExistingPriceLabel(product: ExistingProductPreview): string {
  if (normalizeText(product.jenis_harga).includes("rentang")) {
    const min = parsePrice(product.harga_min);
    const max = parsePrice(product.harga_max);
    return min === null || max === null
      ? "-"
      : `${formatRupiah(min)} - ${formatRupiah(max)}`;
  }

  const price = parsePrice(product.harga);
  return price === null ? "-" : formatRupiah(price);
}

function getUpdateFieldChanges(entry: PreviewEntry): ProductFieldChange[] {
  const existing = entry.match?.product;
  if (!existing || entry.match?.method === "ambiguous") return [];

  const nextPrice = entry.item.priceLabel;
  const currentPrice = getExistingPriceLabel(existing);
  if (
    nextPrice === "Harga belum dipetakan" ||
    currentPrice === nextPrice
  ) {
    return [];
  }

  return [{
    sheet: entry.item.row.sheetName,
    rowNumber: entry.item.row.rowNumber,
    sku: existing.kode_produk,
    name: existing.nama_produk,
    before: currentPrice,
    after: nextPrice,
  }];
}

function formatCompactRupiah(value: number): string {
  if (value >= 1_000_000) {
    return `Rp ${(value / 1_000_000).toLocaleString("id-ID", {
      maximumFractionDigits: 1,
    })} Juta`;
  }
  return formatRupiah(value);
}

function formatImportResultAlert(data: ImportResult): string {
  const lines = [
    `${data.berhasil} berhasil · ${data.dilewati ?? 0} dilewati · ${data.gagal} gagal dari ${data.total} baris.`,
  ];
  const failedRows = data.detailGagal?.slice(0, 5) ?? [];
  if (failedRows.length > 0) {
    lines.push("", "Contoh baris yang perlu diperbaiki:");
    for (const item of failedRows) {
      const location = [
        item.sheet ? `Sheet ${item.sheet}` : "",
        `baris ${item.baris}`,
        item.nama ? `produk "${item.nama}"` : "",
      ].filter(Boolean).join(" · ");
      lines.push(`${location}: ${item.pesan}`);
    }
  }
  const remaining = data.gagal - failedRows.length;
  if (remaining > 0) {
    lines.push(`...dan ${remaining} baris gagal lainnya.`);
  }
  return lines.join("\n");
}

function validateRows(
  rows: ParsedRow[],
  mapping: ImportMapping
): ValidatedRow[] {
  const skuCounts = new Map<string, number>();
  for (const row of rows) {
    const sku = getMappedText(row, "sku", mapping).toLowerCase();
    if (sku) skuCounts.set(sku, (skuCounts.get(sku) ?? 0) + 1);
  }

  return rows.map((row) => {
    const name = getMappedText(row, "name", mapping);
    const sku = getMappedText(row, "sku", mapping);
    const category = getMappedText(row, "category", mapping);
    const priceType = normalizeText(
      getMappedText(row, "priceType", mapping)
    );
    const fixedPrice = parsePrice(
      getMappedRawValue(row, "fixedPrice", mapping)
    );
    const priceMin = parsePrice(getMappedRawValue(row, "priceMin", mapping));
    const priceMax = parsePrice(getMappedRawValue(row, "priceMax", mapping));
    const isRange =
      priceType.includes("rentang") ||
      priceType.includes("range") ||
      (!priceType && (priceMin !== null || priceMax !== null));
    const issues: string[] = [];
    let estimatedValue = 0;
    let priceLabel = "Harga belum dipetakan";

    if (!name) issues.push("Nama produk kosong.");
    if (name.length > 191) issues.push("Nama produk melebihi 191 karakter.");
    if (!category) issues.push("Kategori tidak ditemukan.");
    if (sku.length > 80) issues.push("SKU melebihi 80 karakter.");
    if (sku && (skuCounts.get(sku.toLowerCase()) ?? 0) > 1) {
      issues.push("SKU duplikat di dalam file.");
    }

    if (isRange) {
      if (priceMin === null || priceMax === null || priceMin <= 0 || priceMax < priceMin) {
        issues.push("Harga rentang harus memiliki nilai minimum dan maksimum yang valid.");
      } else {
        estimatedValue = priceMin;
        priceLabel = `${formatRupiah(priceMin)} - ${formatRupiah(priceMax)}`;
      }
    } else if (fixedPrice === null || fixedPrice <= 0) {
      issues.push("Harga tetap harus lebih dari 0.");
    } else {
      estimatedValue = fixedPrice;
      priceLabel = formatRupiah(fixedPrice);
    }

    return {
      row,
      name,
      sku,
      category,
      priceLabel,
      estimatedValue,
      issues,
    };
  });
}

async function getFileChecksum(file: File): Promise<string> {
  if (!globalThis.crypto?.subtle) return "";
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    await file.arrayBuffer()
  );
  return Array.from(new Uint8Array(digest))
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("");
}

function buildMappedFile(
  file: File,
  parsed: ParsedWorkbook,
  mapping: ImportMapping
): File {
  const fields = templateFields.filter(
    ({ key }) =>
      key === "name" ||
      key === "sku" ||
      key === "category" ||
      Boolean(mapping[key])
  );
  const rows = parsed.rows.map((row) =>
    fields.map(({ key }) => {
      const value = getMappedRawValue(row, key, mapping);
      if (key !== "priceType") return value;

      const normalized = normalizeText(value);
      if (normalized.includes("rentang") || normalized.includes("range")) {
        return "rentang";
      }
      if (normalized.includes("tetap") || normalized.includes("fixed")) {
        return "tetap";
      }
      return String(value ?? "").trim();
    })
  );
  const worksheet = XLSX.utils.aoa_to_sheet([
    fields.map(({ header }) => header),
    ...rows,
  ]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Import Produk");
  const bytes = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
  const baseName = file.name.replace(/\.[^.]+$/, "");

  return new File([bytes], `${baseName}-mapped.xlsx`, {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

function ImportStepper({ step }: { step: 1 | 2 | 3 }) {
  const steps = [
    { number: 1, title: "Unggah Berkas", description: "Format .xlsx atau .csv standar" },
    { number: 2, title: "Pemetaan Kolom & Validasi", description: "Audit skema harga & komoditas" },
    { number: 3, title: "Konfirmasi & Simpan", description: "Publikasi live portal B2B" },
  ];

  return (
    <div className="grid gap-2 rounded-2xl border border-admin-border bg-admin-surface p-3 md:grid-cols-3">
      {steps.map((item) => {
        const complete = item.number < step;
        const active = item.number === step;
        const emphasized = active && item.number === 2;
        return (
          <div
            key={item.number}
            className={`flex min-h-[62px] items-center gap-3 rounded-xl border px-3 py-2 ${
              active
                ? "border-admin-primary bg-admin-primary text-white shadow-sm"
                : complete
                  ? "border-admin-border bg-admin-surface text-admin-text"
                  : "border-admin-border-soft bg-admin-neutral-muted text-admin-text-muted"
            }`}
          >
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                active
                  ? "bg-admin-surface text-admin-primary"
                  : complete
                    ? "bg-cyan-100 text-cyan-800"
                    : "bg-admin-border-soft text-admin-text-muted"
              }`}
            >
              {complete ? <CheckCircle2 size={17} /> : item.number}
            </span>
            <span className="min-w-0">
              <span className={`block font-bold ${emphasized ? "text-sm" : "text-xs"}`}>
                {item.title}
              </span>
              <span className={`mt-0.5 block ${emphasized ? "text-xs" : "text-[10px]"} ${active ? "text-white/75" : "text-admin-text-muted"}`}>
                {item.description}
              </span>
            </span>
            {active && <span className="ml-auto rounded-full bg-cyan-400/20 px-2 py-1 text-[9px] font-bold text-cyan-100">AKTIF</span>}
          </div>
        );
      })}
    </div>
  );
}

function SummaryCard({
  label,
  value,
  note,
  accent = false,
}: {
  label: string;
  value: string;
  note?: string;
  accent?: boolean;
}) {
  return (
    <div className={`min-w-0 rounded-xl border border-admin-border-soft p-3 shadow-sm ${accent ? "bg-cyan-50" : "bg-admin-surface"}`}>
      <p className="text-[9px] font-bold uppercase tracking-wide text-admin-text-muted">{label}</p>
      <p className="mt-1 break-words text-lg font-black leading-tight text-admin-primary">{value}</p>
      {note && <p className="mt-1 text-[10px] leading-4 text-admin-text-muted">{note}</p>}
    </div>
  );
}

function ProductPreviewTable({
  title,
  rows,
  mapping,
  type,
}: {
  title: string;
  rows: PreviewEntry[];
  mapping: ImportMapping;
  type: "new" | "update";
}) {
  const visibleRows = rows.slice(0, 5);

  return (
    <section className="overflow-hidden rounded-2xl border border-admin-border bg-admin-surface shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-admin-border-soft p-4 sm:px-5">
        <div>
          <h2 className="text-sm font-bold text-admin-primary">{title}</h2>
          <p className="mt-1 text-[10px] text-admin-text-muted">
            Menampilkan {visibleRows.length} dari {rows.length} baris.
          </p>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-[760px] w-full text-left text-[10px]">
          <thead className="bg-admin-neutral-muted text-[9px] font-bold uppercase text-admin-text-muted">
            <tr>
              <th className="px-3 py-3">Sheet / Baris</th>
              <th className="px-3 py-3">SKU Produk</th>
              <th className="px-3 py-3">Nama Produk</th>
              <th className="px-3 py-3">Kategori</th>
              <th className="px-3 py-3">Harga</th>
              <th className="px-3 py-3">Satuan</th>
              <th className="px-3 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-admin-border-soft">
            {visibleRows.map(({ item, match }, index) => (
              <tr
                key={`${item.row.sheetName}-${item.row.rowNumber}-${index}`}
                className={index % 2 ? "bg-admin-neutral-muted/40" : ""}
              >
                <td className="whitespace-nowrap px-3 py-3 text-admin-text-muted">
                  {item.row.sheetName} / {item.row.rowNumber}
                </td>
                <td className="px-3 py-3 font-mono text-[9px] font-bold text-admin-primary">
                  {item.sku || "Otomatis"}
                </td>
                <td className="max-w-[180px] px-3 py-3">
                  <p className="font-bold text-admin-text">{item.name || "-"}</p>
                  <p className="mt-0.5 max-w-[170px] truncate text-[9px] text-admin-text-muted">
                    {getMappedText(item.row, "description", mapping) || "Deskripsi belum tersedia"}
                  </p>
                </td>
                <td className="px-3 py-3 text-admin-text-muted">{item.category || "-"}</td>
                <td className="px-3 py-3 font-semibold text-admin-primary">{item.priceLabel}</td>
                <td className="px-3 py-3 text-admin-text-muted">
                  {getMappedText(item.row, "unit", mapping) || "unit"}
                </td>
                <td className="px-3 py-3">
                  {item.issues.length > 0 ? (
                    <span
                      className="rounded-full bg-amber-50 px-2 py-1 text-[9px] font-bold text-amber-800"
                      title={item.issues.join(" ")}
                    >
                      Perlu ditinjau
                    </span>
                  ) : type === "new" ? (
                    <span className="rounded-full bg-cyan-50 px-2 py-1 text-[9px] font-bold text-cyan-800">
                      Akan ditambahkan
                    </span>
                  ) : match?.method === "ambiguous" ? (
                    <span className="rounded-full bg-amber-50 px-2 py-1 text-[9px] font-bold text-amber-800">
                      Perlu SKU unik
                    </span>
                  ) : (
                    <span className="rounded-full bg-blue-50 px-2 py-1 text-[9px] font-bold text-blue-800">
                      {match?.method === "sku" ? "SKU cocok" : match?.method === "category" ? "Kategori & nama cocok" : "Nama cocok"}
                    </span>
                  )}
                </td>
              </tr>
            ))}
            {visibleRows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-admin-text-muted">
                  Tidak ada data pada bagian ini.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ProductUpdateChangesTable({
  rows,
}: {
  rows: ProductFieldChange[];
}) {
  return (
    <section
      id="tabel-perubahan-update"
      className="overflow-hidden rounded-2xl border border-admin-border bg-admin-surface shadow-sm"
      aria-label="Tabel perubahan data produk existing"
    >
      <div className="border-b border-admin-border-soft p-4 sm:px-5">
        <h2 className="text-sm font-bold text-admin-primary">
          Perubahan Harga Produk Existing
        </h2>
        <p className="mt-1 text-[10px] text-admin-text-muted">
          Perbandingan harga saat ini dengan harga dari file import.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-[760px] w-full text-left text-[10px]">
          <thead className="bg-admin-neutral-muted text-[9px] font-bold uppercase text-admin-text-muted">
            <tr>
              <th className="px-3 py-3">SKU / Produk</th>
              <th className="px-3 py-3">Sheet / Baris</th>
              <th className="px-3 py-3">Harga Saat Ini</th>
              <th className="px-3 py-3">Harga dari File</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-admin-border-soft">
            {rows.map((change, index) => (
              <tr
                key={`${change.sheet}-${change.rowNumber}-${change.sku}`}
                className={index % 2 ? "bg-admin-neutral-muted/40" : ""}
              >
                <td className="max-w-56 px-3 py-3">
                  <p className="font-mono text-[9px] font-bold text-admin-primary">
                    {change.sku}
                  </p>
                  <p className="mt-0.5 truncate font-semibold text-admin-text">
                    {change.name}
                  </p>
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-admin-text-muted">
                  {change.sheet} / {change.rowNumber}
                </td>
                <td className="max-w-64 whitespace-pre-wrap break-words px-3 py-3 text-admin-text-muted">
                  {change.before}
                </td>
                <td className="max-w-64 whitespace-pre-wrap break-words px-3 py-3 font-semibold text-admin-primary">
                  {change.after}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={4} className="px-3 py-6 text-center text-admin-text-muted">
                  Tidak ada perubahan harga yang terdeteksi.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function ProductImportWizard() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [parsed, setParsed] = useState<ParsedWorkbook | null>(null);
  const [mapping, setMapping] = useState<ImportMapping>(emptyMapping);
  const [autoMapping, setAutoMapping] = useState<ImportMapping>(emptyMapping);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [dragging, setDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [loadingExistingProducts, setLoadingExistingProducts] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [existingProducts, setExistingProducts] = useState<ExistingProductPreview[] | null>(null);
  const [validatedAt, setValidatedAt] = useState<Date | null>(null);
  const [processingTimeMs, setProcessingTimeMs] = useState<number | null>(null);
  const [checksum, setChecksum] = useState("");
  const [showAllPreviewRows, setShowAllPreviewRows] = useState(false);
  const [showSkuConflictDetails, setShowSkuConflictDetails] = useState(false);

  const validatedRows = useMemo(
    () => (parsed ? validateRows(parsed.rows, mapping) : []),
    [parsed, mapping]
  );
  const validRows = validatedRows.filter((item) => item.issues.length === 0);
  const previewGroups = useMemo(() => {
    const newRows: PreviewEntry[] = [];
    const updateRows: PreviewEntry[] = [];

    for (const item of validatedRows) {
      const match = existingProducts
        ? findExistingProductMatch(item, existingProducts)
        : null;
      if (match) {
        updateRows.push({ item, match });
      } else {
        newRows.push({ item, match: null });
      }
    }

    return { newRows, updateRows };
  }, [existingProducts, validatedRows]);
  const updateFieldChanges = useMemo(
    () =>
      previewGroups.updateRows.flatMap((entry) =>
        getUpdateFieldChanges(entry)
      ),
    [previewGroups.updateRows]
  );
  const invalidRows = validatedRows.length - validRows.length;
  const skuConflictRows = validatedRows.filter((item) =>
    item.issues.includes("SKU duplikat di dalam file.")
  );
  const skuConflictCount = skuConflictRows.length;
  const mappedColumnCount = visibleMappingFields.filter(
    (field) => mapping[field.key]
  ).length;
  const mappingCompletion = visibleMappingFields.length
    ? Math.round((mappedColumnCount / visibleMappingFields.length) * 100)
    : 0;
  const estimatedTotal = validRows.reduce(
    (sum, item) => sum + item.estimatedValue,
    0
  );
  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of validatedRows) {
      const category = row.category || "Belum dipetakan";
      counts.set(category, (counts.get(category) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [validatedRows]);

  const mappingErrors = useMemo(() => {
    const errors: string[] = [];
    if (!mapping.name) errors.push("Pemetaan nama produk wajib dipilih.");
    if (!mapping.category) errors.push("Pemetaan kategori atau nama sheet wajib dipilih.");
    if (
      !mapping.fixedPrice &&
      !(mapping.priceMin && mapping.priceMax)
    ) {
      errors.push("Pemetaan harga tetap atau harga minimum dan maksimum wajib dipilih.");
    }
    return errors;
  }, [mapping]);
  const validationPassed = invalidRows === 0 && mappingErrors.length === 0;

  async function fetchExistingProducts(): Promise<ExistingProductPreview[]> {
    const response = await fetch(
      "/api/produk?admin=1&codesOnly=1&includeDetails=1",
      { cache: "no-store" }
    );
    const data = (await response.json().catch(() => null)) as
      | {
          produk?: ExistingProductPreview[];
          error?: string;
        }
      | null;
    if (!response.ok) {
      throw new Error(data?.error || "Data produk yang sudah ada gagal dimuat.");
    }
    if (!data || !Array.isArray(data.produk)) {
      throw new Error("Server mengembalikan daftar produk yang tidak valid.");
    }
    return data.produk;
  }

  async function handleFile(fileToRead: File | null) {
    if (!fileToRead || parsing || loadingExistingProducts) return;
    const startedAt = performance.now();
    let parsedSuccessfully = false;
    setError("");
    setResult(null);
    setFile(null);
    setParsed(null);
    setExistingProducts(null);
    setProcessingTimeMs(null);
    setShowAllPreviewRows(false);
    setShowSkuConflictDetails(false);
    setStep(1);

    const extension = fileToRead.name.split(".").pop()?.toLowerCase();
    if (!["xlsx", "xls", "csv"].includes(extension ?? "")) {
      setError("Format file harus XLSX, XLS, atau CSV.");
      return;
    }
    if (fileToRead.size > MAX_FILE_SIZE) {
      setError("Ukuran file maksimal 5 MB.");
      return;
    }

    setParsing(true);
    try {
      const workbook = parseWorkbook(await fileToRead.arrayBuffer());
      const detectedMapping = detectMapping(workbook.headers, workbook.rows);
      const hash = await getFileChecksum(fileToRead);

      setFile(fileToRead);
      setParsed(workbook);
      setMapping(detectedMapping);
      setAutoMapping(detectedMapping);
      setChecksum(hash);
      setValidatedAt(new Date());
      setProcessingTimeMs(performance.now() - startedAt);
      parsedSuccessfully = true;
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "File tidak dapat dibaca. Periksa format dan isi file."
      );
    } finally {
      setParsing(false);
    }

    if (parsedSuccessfully) {
      setLoadingExistingProducts(true);
      try {
        setExistingProducts(await fetchExistingProducts());
      } catch (cause) {
        setError(
          cause instanceof Error
            ? cause.message
            : "Data produk yang sudah ada gagal dimuat."
        );
      } finally {
        setLoadingExistingProducts(false);
      }
    }
  }

  function updateMapping(field: MappingKey, value: string) {
    setMapping((current) => ({ ...current, [field]: value }));
    setError("");
  }

  function removeFile() {
    setFile(null);
    setParsed(null);
    setMapping(emptyMapping);
    setAutoMapping(emptyMapping);
    setChecksum("");
    setValidatedAt(null);
    setProcessingTimeMs(null);
    setResult(null);
    setExistingProducts(null);
    setShowAllPreviewRows(false);
    setShowSkuConflictDetails(false);
    setError("");
    setStep(1);
    if (inputRef.current) inputRef.current.value = "";
  }

  function continueToMapping() {
    if (!file || !parsed) {
      setError("Pilih file yang valid sebelum melanjutkan.");
      return;
    }
    setError("");
    setStep(2);
  }

  async function continueToConfirmation() {
    if (mappingErrors.length > 0) {
      setError(mappingErrors[0]);
      return;
    }
    if (validRows.length === 0) {
      setError("Tidak ada baris valid untuk diimpor. Periksa pemetaan dan data file.");
      return;
    }

    setLoadingExistingProducts(true);
    setError("");
    try {
      setExistingProducts(await fetchExistingProducts());
      setValidatedAt(new Date());
      setStep(3);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Data produk yang sudah ada gagal dimuat."
      );
    } finally {
      setLoadingExistingProducts(false);
    }
  }

  async function confirmImport() {
    if (!file || !parsed || validRows.length === 0) {
      const message = "File atau data validasi tidak tersedia.";
      setError(message);
      await Swal.fire({
        title: "Data belum siap",
        text: message,
        icon: "warning",
        confirmButtonText: "Mengerti",
      });
      return;
    }

    if (!existingProducts) {
      const message = "Daftar produk existing belum dimuat. Kembali ke pratinjau dan coba lagi.";
      setError(message);
      await Swal.fire({
        title: "Pratinjau belum siap",
        text: message,
        icon: "warning",
        confirmButtonText: "Mengerti",
      });
      return;
    }

    const newCount = previewGroups.newRows.filter(
      ({ item }) => item.issues.length === 0
    ).length;
    const updateCount = previewGroups.updateRows.filter(
      ({ item }) => item.issues.length === 0
    ).length;
    const confirmation = await Swal.fire({
      title: "Konfirmasi import & update produk?",
      text: `${newCount} produk baru akan ditambahkan dan ${updateCount} produk existing akan diperbarui. ${invalidRows} baris perlu ditinjau dan mungkin ditolak server.`,
      icon: "question",
      showCancelButton: true,
      confirmButtonColor: "var(--palette-admin-primary)",
      cancelButtonColor: "var(--palette-admin-text-muted)",
      confirmButtonText: "Ya, proses semua data",
      cancelButtonText: "Periksa kembali",
      reverseButtons: true,
    });
    if (!confirmation.isConfirmed) return;

    setSaving(true);
    setError("");
    try {
      const mappedFile = buildMappedFile(file, parsed, mapping);
      if (mappedFile.size > MAX_FILE_SIZE) {
        throw new Error("File hasil pemetaan melebihi batas 5 MB.");
      }

      const formData = new FormData();
      formData.append("file", mappedFile);
      formData.append("mode", "semua");
      const response = await fetch("/api/produk/import", {
        method: "POST",
        body: formData,
      });
      const data = (await response.json().catch(() => null)) as
        | (ImportResult & { error?: string })
        | null;
      if (!response.ok) {
        throw new Error(data?.error || "Import gagal. Periksa kembali file.");
      }
      if (!data) {
        throw new Error("Server mengembalikan respons import yang tidak valid.");
      }
      setResult(data);
      await Swal.fire({
        title: data.gagal > 0 ? "Import selesai dengan error" : "Import berhasil",
        text: formatImportResultAlert(data),
        icon: data.gagal > 0 ? "warning" : "success",
        width: data.gagal > 0 ? 600 : undefined,
        customClass: {
          htmlContainer: "text-left whitespace-pre-line",
        },
        confirmButtonText: "Lihat hasil",
      });
    } catch (cause) {
      const message =
        cause instanceof Error
          ? cause.message
          : "Terjadi kesalahan saat menyimpan import.";
      setError(message);
      await Swal.fire({
        title: "Import gagal",
        text: message,
        icon: "error",
        confirmButtonText: "Mengerti",
      });
    } finally {
      setSaving(false);
    }
  }

  const selectedHeaders = new Set(
    Object.values(mapping).filter((value) => value && value !== SHEET_CATEGORY)
  );

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-admin-border bg-gradient-to-br from-admin-surface via-white to-admin-primary-soft p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
          <div className="min-w-0">
            <span className="inline-flex rounded-full bg-admin-primary px-3 py-1.5 text-[9px] font-bold uppercase tracking-wide text-white">
              Operational Data Ingestion &amp; Bulk Upload
            </span>
            <p className="mt-2 text-[10px] font-medium text-admin-text-muted">
              Katalog B2B Multi-Kategori
            </p>
            <h1 className="mt-1 text-xl font-black tracking-tight text-admin-primary sm:text-2xl">
              Import Produk &amp; Update Data (Excel / CSV)
            </h1>
            <p className="mt-2 max-w-2xl text-xs leading-5 text-admin-text-muted sm:text-sm">
              Unggah satu file untuk menambahkan produk baru sekaligus memperbarui data produk yang sudah ada, dengan validasi skema otomatis dan pratinjau terpisah sebelum diproses.
            </p>
          </div>
          <a
            href="/templates/Template_Import_Terbaru.xlsx"
            download="Template_Import_Terbaru.xlsx"
            className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-admin-primary px-3 py-2 text-[11px] font-bold text-white transition hover:bg-admin-primary-hover"
          >
            <Download size={15} />
            Download Template Excel (.xlsx)
          </a>
        </div>
      </section>

      <ImportStepper step={step} />

      {step === 1 && (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(260px,.8fr)]">
          <section className="self-start space-y-4 rounded-2xl border border-admin-border bg-admin-surface p-4 shadow-sm sm:p-5">
            <div
              onDragEnter={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragOver={(event) => event.preventDefault()}
              onDragLeave={(event) => {
                if (event.currentTarget === event.target) setDragging(false);
              }}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                void handleFile(event.dataTransfer.files[0] ?? null);
              }}
              className={`flex min-h-[230px] flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-8 text-center transition ${
                dragging
                  ? "border-admin-tertiary bg-cyan-50"
                  : "border-admin-border bg-admin-neutral-muted/50"
              }`}
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-admin-primary-soft text-admin-primary">
                <Upload size={22} />
              </span>
              <h2 className="mt-4 text-sm font-bold text-admin-primary">
                Tarik &amp; lepaskan file Excel atau CSV di sini
              </h2>
              <p className="mt-1 max-w-md text-[11px] leading-5 text-admin-text-muted">
                Atau klik tombol di bawah untuk memilih file dari penyimpanan lokal komputer operasional Anda.
              </p>
              <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                {[".XLSX", ".XLS", ".CSV UTF-8", "Maksimal 5 MB"].map((item) => (
                  <span key={item} className="rounded bg-admin-border-soft px-2 py-1 text-[9px] font-semibold text-admin-text-muted">{item}</span>
                ))}
              </div>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={parsing || loadingExistingProducts}
                className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-lg bg-admin-primary px-5 py-2 text-xs font-bold text-white transition hover:bg-admin-primary-hover disabled:opacity-60"
              >
                {parsing ? <Loader2 size={15} className="animate-spin" /> : <FileSpreadsheet size={15} />}
                {parsing ? "Membaca file..." : "Pilih File dari Komputer"}
              </button>
              <input
                ref={inputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                disabled={parsing || loadingExistingProducts}
                onChange={(event) => {
                  void handleFile(event.currentTarget.files?.[0] ?? null);
                  event.currentTarget.value = "";
                }}
              />
            </div>

            {error && (
              <p role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-xs font-medium text-red-700">
                <CircleAlert size={16} className="mt-0.5 shrink-0" />
                {error}
              </p>
            )}

            {file && parsed && (
              <div className="space-y-3 rounded-xl border border-admin-border bg-admin-neutral-muted p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-admin-primary text-white">
                      <FileSpreadsheet size={19} />
                    </span>
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-xs font-bold text-admin-primary">
                        <span className="max-w-[260px] truncate">{file.name}</span>
                        <span className="rounded bg-admin-primary-soft px-1.5 py-0.5 text-[8px] uppercase text-admin-primary">
                          {file.name.split(".").pop()}
                        </span>
                      </p>
                      <p className="mt-1 text-[11px] text-admin-text-muted">
                        Ukuran: {(file.size / (1024 * 1024)).toFixed(1)} MB
                        {" · "}Baris Terbaca: {parsed.rows.length} Baris Data
                      </p>
                      <p className="mt-1 text-[10px] text-admin-text-muted">
                        Waktu unggah: {validatedAt
                          ? `${validatedAt.toLocaleTimeString("en-GB", {
                              timeZone: "Asia/Jakarta",
                              hour: "2-digit",
                              minute: "2-digit",
                              second: "2-digit",
                              hour12: false,
                            })} WIB`
                          : "-"}
                      </p>
                    </div>
                  </div>
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[9px] font-bold ${
                    invalidRows === 0
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-amber-50 text-amber-800"
                  }`}>
                    <BadgeCheck size={13} />
                    {invalidRows === 0
                      ? "Validasi Berhasil – Siap Diproses"
                      : `${invalidRows} baris perlu ditinjau`}
                  </span>
                  <button
                    type="button"
                    onClick={removeFile}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-red-600 transition hover:bg-red-50"
                    aria-label="Hapus file yang dipilih"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <SummaryCard
                    label="Total SKU Ditemukan"
                    value={String(parsed.rows.length)}
                  />
                  <SummaryCard
                    label="Kolom Terpetakan"
                    value={`${mappedColumnCount}/${visibleMappingFields.length}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowSkuConflictDetails((current) => !current)}
                    disabled={skuConflictCount === 0}
                    aria-expanded={showSkuConflictDetails}
                    aria-controls="sku-conflict-details"
                    className={`min-w-0 rounded-xl border border-admin-border-soft p-3 text-left shadow-sm transition ${
                      showSkuConflictDetails
                        ? "bg-amber-50 ring-1 ring-amber-200"
                        : "bg-admin-surface"
                    } ${
                      skuConflictCount > 0
                        ? "cursor-pointer hover:border-amber-300 hover:bg-amber-50"
                        : "cursor-default"
                    } disabled:opacity-100`}
                  >
                    <span className="block text-[9px] font-bold uppercase tracking-wide text-admin-text-muted">
                      Anomali / Konflik SKU
                    </span>
                    <span className="mt-1 block break-words text-lg font-black leading-tight text-admin-primary">
                      {skuConflictCount === 0 ? "0 Nihil" : String(skuConflictCount)}
                    </span>
                    {skuConflictCount > 0 && (
                      <span className="mt-1 block text-[9px] font-semibold text-amber-800">
                        {showSkuConflictDetails ? "Tutup detail" : "Klik untuk melihat data"}
                      </span>
                    )}
                  </button>
                  <SummaryCard
                    label="Estimasi Nilai Batch"
                    value={formatCompactRupiah(estimatedTotal)}
                    accent
                  />
                </div>

                {showSkuConflictDetails && skuConflictRows.length > 0 && (
                  <section
                    id="sku-conflict-details"
                    className="overflow-hidden rounded-lg border border-amber-200 bg-amber-50"
                    aria-label="Detail konflik SKU"
                  >
                    <div className="flex items-start gap-2 border-b border-amber-200 px-3 py-2.5">
                      <CircleAlert size={14} className="mt-0.5 shrink-0 text-amber-700" />
                      <div>
                        <h3 className="text-[10px] font-bold text-amber-900">
                          Data SKU Duplikat
                        </h3>
                        <p className="mt-0.5 text-[9px] text-amber-800">
                          SKU berikut muncul lebih dari satu kali dalam file. Periksa baris dan perbaiki sebelum melanjutkan.
                        </p>
                      </div>
                    </div>
                    <div className="max-h-56 overflow-auto">
                      <table className="min-w-full text-left text-[10px]">
                        <thead className="sticky top-0 bg-amber-100 text-[9px] font-bold uppercase text-amber-900">
                          <tr>
                            <th className="px-3 py-2">SKU</th>
                            <th className="px-3 py-2">Nama Produk</th>
                            <th className="px-3 py-2">Kategori</th>
                            <th className="px-3 py-2">Sheet / Baris</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-amber-100 bg-white">
                          {skuConflictRows.map((item, index) => (
                            <tr key={`${item.row.sheetName}-${item.row.rowNumber}-${index}`}>
                              <td className="px-3 py-2 font-mono font-bold text-amber-900">
                                {item.sku || "-"}
                              </td>
                              <td className="px-3 py-2 text-admin-text">
                                {item.name || "-"}
                              </td>
                              <td className="px-3 py-2 text-admin-text-muted">
                                {item.category || "-"}
                              </td>
                              <td className="px-3 py-2 text-admin-text-muted">
                                {item.row.sheetName} / {item.row.rowNumber}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}

                <div className="overflow-hidden rounded-lg border border-admin-border bg-admin-surface">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-admin-border-soft px-3 py-2.5">
                    <h3 className="text-[10px] font-bold text-admin-primary">
                      Pratinjau File Mentah (Semua Kolom)
                    </h3>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-admin-neutral-muted px-2 py-1 text-[8px] font-semibold text-admin-text-muted">
                        Menampilkan {Math.min(showAllPreviewRows ? parsed.rows.length : 4, parsed.rows.length)} dari {parsed.rows.length}
                      </span>
                      {parsed.rows.length > 4 && (
                        <button
                          type="button"
                          onClick={() => setShowAllPreviewRows((current) => !current)}
                          className="text-[9px] font-semibold text-admin-primary hover:underline"
                        >
                          {showAllPreviewRows ? "Tampilkan Sampel" : "Buka Tampilan Lengkap"}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="min-w-max text-left text-[10px]">
                      <thead className="bg-admin-neutral-muted text-[9px] font-bold uppercase text-admin-text-muted">
                        <tr>
                          <th className="whitespace-nowrap px-3 py-2">Nama Barang</th>
                          <th className="whitespace-nowrap px-3 py-2">Kode SKU</th>
                          <th className="whitespace-nowrap px-3 py-2">Kategori</th>
                          <th className="whitespace-nowrap px-3 py-2">Sub Kategori</th>
                          <th className="whitespace-nowrap px-3 py-2">Harga</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-admin-border-soft">
                        {(showAllPreviewRows
                          ? validatedRows
                          : validatedRows.slice(0, 4)
                        ).map((item, index) => (
                          <tr key={`${item.row.sheetName}-${item.row.rowNumber}-${index}`}>
                            <td className="max-w-64 whitespace-pre-wrap break-words px-3 py-2 text-admin-text">
                              {item.name || "-"}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 font-mono text-admin-text">
                              {item.sku || "-"}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 text-admin-text">
                              {item.category || "-"}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 text-admin-text">
                              {getMappedText(item.row, "subcategory", mapping) || "-"}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2 font-semibold text-admin-primary">
                              {item.priceLabel}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {loadingExistingProducts && (
                  <p
                    role="status"
                    className="flex items-center gap-2 rounded-lg bg-admin-primary-soft p-3 text-[10px] font-medium text-admin-primary"
                  >
                    <Loader2 size={14} className="animate-spin" />
                    Memeriksa kecocokan produk dan perubahan data...
                  </p>
                )}
                {existingProducts && updateFieldChanges.length > 0 && (
                  <ProductUpdateChangesTable rows={updateFieldChanges} />
                )}
                {existingProducts &&
                  updateFieldChanges.length === 0 &&
                  previewGroups.updateRows.length > 0 && (
                    <p className="rounded-lg bg-admin-neutral-muted p-3 text-[10px] text-admin-text-muted">
                      Produk existing cocok, tetapi tidak ada perubahan harga. Jika nama produk ambigu, isi SKU agar produk dapat ditentukan.
                    </p>
                  )}
                {existingProducts &&
                  previewGroups.updateRows.length === 0 && (
                    <p className="rounded-lg bg-admin-neutral-muted p-3 text-[10px] text-admin-text-muted">
                      Tidak ditemukan produk existing yang cocok berdasarkan SKU, nama, atau kategori; pratinjau update harga tidak ditampilkan.
                    </p>
                  )}
              </div>
            )}

            <div className="flex flex-col justify-between gap-3 border-t border-admin-border-soft pt-4 sm:flex-row sm:items-center">
              <span className="text-[10px] text-admin-text-muted">
                {!file && "File akan diperiksa kembali oleh server sebelum masuk ke katalog."}
              </span>
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                {file && (
                  <button
                    type="button"
                    onClick={removeFile}
                    className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-admin-border bg-admin-neutral-muted px-4 py-2 text-[10px] font-semibold text-admin-text transition hover:bg-admin-border-soft"
                  >
                    <Trash2 size={13} /> Batal / Hapus File
                  </button>
                )}
                <button
                  type="button"
                  onClick={continueToMapping}
                  disabled={!parsed || parsing}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-admin-primary px-5 py-2 text-xs font-bold text-white transition hover:bg-admin-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Lanjutkan ke Pemetaan Kolom ({parsed?.rows.length ?? 0} Baris)
                  <ArrowRight size={15} />
                </button>
              </div>
            </div>
          </section>

          <aside className="rounded-2xl border border-admin-border bg-admin-surface p-4 shadow-sm sm:p-5">
            <h2 className="flex items-center gap-2 text-base font-bold text-admin-primary">
              <Info size={19} className="text-admin-tertiary" />
              Panduan Ketentuan Format Data
            </h2>
            <p className="mt-2 text-xs leading-5 text-admin-text-muted">
              Pastikan format tabel file Anda mengikuti standardisasi basis data CV Beli Indonesia agar proses sinkronisasi katalog berlangsung instan tanpa galat:
            </p>
            <div className="mt-4 space-y-3">
              {[
                ["Kolom Wajib Diisi", "Nama Produk, Kategori, Harga Satuan, dan Satuan Unit tidak boleh kosong."],
                ["SKU Otomatis (Opsional)", "Bila kolom SKU dibiarkan kosong, sistem secara mandiri membangkitkan prefix berdasarkan subkategori."],
                ["4 Kategori Resmi", "Gunakan salah satu dari: Bahan Baku & Food Supplies, Peralatan, Perawatan, Perizinan."],
                ["Format Angka Harga Murni", "Gunakan angka polos tanpa tanda titik/koma desimal/Rp (contoh: 15000000)."],
              ].map(([title, detail]) => (
                <div key={title} className="rounded-lg border border-admin-border-soft bg-admin-neutral-muted p-4">
                  <p className="flex items-center gap-2 text-xs font-bold text-admin-primary">
                    <BadgeCheck size={16} className="shrink-0 text-cyan-700" />
                    {title}
                  </p>
                  <p className="mt-1.5 pl-7 text-[11px] leading-5 text-admin-text-muted">{detail}</p>
                </div>
              ))}
            </div>
          </aside>
        </div>
      )}

      {step === 2 && parsed && (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(260px,.75fr)]">
          <div className="space-y-4">
            <section className="overflow-hidden rounded-2xl border border-admin-border bg-admin-surface shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-admin-border-soft p-4 sm:px-5">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-bold text-admin-primary">
                    <Database size={15} className="text-cyan-700" />
                    Pemetaan Kolom Database B2B
                  </h2>
                  <p className="mt-1 text-[11px] text-admin-text-muted">
                    Konfirmasi keselarasan nama kolom file dengan database inventaris CV Beli Indonesia.
                  </p>
                </div>
                <div className="rounded-lg bg-admin-neutral-muted px-3 py-2 text-center">
                  <p className="text-[9px] font-bold uppercase tracking-wide text-admin-text-muted">
                    Tingkat Keselarasan
                  </p>
                  <p className="text-sm font-black text-cyan-800">{mappingCompletion}%</p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-[720px] w-full text-left text-[10px]">
                  <thead className="bg-admin-neutral-muted text-[10px] font-bold uppercase tracking-wide text-admin-text-muted">
                    <tr>
                      <th className="px-3 py-3">Header Excel Asal</th>
                      <th className="px-3 py-3">Field Database B2B Terpilih</th>
                      <th className="px-3 py-3">Status &amp; Contoh Data</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-admin-border-soft">
                    {visibleMappingFields.map((field) => {
                      const source = mapping[field.key];
                      const example = parsed.rows
                        .map((row) => getMappedText(row, field.key, mapping))
                        .find(Boolean);
                      const mapped = Boolean(source);
                      const requiredMissing = Boolean(field.required && !mapped);
                      const automaticallyMapped =
                        mapped && source === autoMapping[field.key];
                      const sourceLabel =
                        source === SHEET_CATEGORY
                          ? `Sheet: ${parsed.rows[0]?.sheetName ?? "kategori"}`
                          : source || "Belum terpetakan";
                      return (
                        <tr key={field.key}>
                          <td className="px-3 py-2.5">
                            <code className={`rounded px-2 py-1 text-[10px] font-bold ${
                              mapped
                                ? "bg-admin-neutral-muted text-admin-primary"
                                : "bg-amber-50 text-amber-800"
                            }`}>
                              {sourceLabel}
                            </code>
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2">
                              <ArrowRight size={13} className="shrink-0 text-admin-text-muted" />
                              <div className="min-w-0 flex-1">
                                <p className="mb-1 text-[11px] font-bold text-admin-primary">
                                  {field.label}
                                  {field.required && (
                                    <span className="ml-1 text-red-600">(Wajib)</span>
                                  )}
                                </p>
                                <select
                                  value={source}
                                  onChange={(event) => updateMapping(field.key, event.target.value)}
                                  className="min-h-9 w-full rounded-md border border-admin-border bg-admin-surface px-2 text-[10px] font-semibold text-admin-primary outline-none focus:border-admin-tertiary"
                                  aria-label={`Pemetaan ${field.label}`}
                                >
                                  <option value="">-- Tidak dipetakan --</option>
                                  {field.key === "category" && (
                                    <option value={SHEET_CATEGORY}>Gunakan nama sheet</option>
                                  )}
                                  {parsed.headers.map((header) => (
                                    <option
                                      key={`${field.key}-${header}`}
                                      value={header}
                                      disabled={selectedHeaders.has(header) && source !== header}
                                    >
                                      {header}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            {requiredMissing ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-1 text-[9px] font-bold text-red-700">
                                <CircleAlert size={12} /> Wajib dipetakan
                              </span>
                            ) : mapped ? (
                              <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[9px] font-bold ${
                                automaticallyMapped
                                  ? "bg-cyan-50 text-cyan-800"
                                  : "bg-blue-50 text-blue-800"
                              }`}>
                                <CheckCircle2 size={12} />
                                {automaticallyMapped ? "Cocok Otomatis (100%)" : "Pemetaan Manual"}
                              </span>
                            ) : (
                              <span className="text-[9px] text-admin-text-muted">
                                {field.required ? "Wajib" : "Opsional"}
                              </span>
                            )}
                            {example && (
                              <p className="mt-1 max-w-[180px] truncate text-[9px] text-admin-text-muted" title={example}>
                                Contoh: {example}
                              </p>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {mappingErrors.length > 0 && (
                <div className="border-t border-red-100 bg-red-50 px-4 py-3 text-[10px] font-medium text-red-700 sm:px-5">
                  {mappingErrors.join(" ")}
                </div>
              )}
            </section>

            <section className="overflow-hidden rounded-2xl border border-admin-border bg-admin-surface shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-admin-border-soft px-4 py-3 sm:px-5">
                <div>
                  <h2 className="flex items-center gap-2 text-sm font-bold text-admin-primary">
                    <CheckCircle2 size={14} className="text-cyan-700" />
                    Ringkasan Hasil Validasi Integritas Data ({validatedRows.length} Baris)
                  </h2>
                  <p className="mt-1 text-[10px] text-admin-text-muted">
                    Pemeriksaan tipe data numerik, relasi kategori, SKU, dan kelengkapan data wajib.
                  </p>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-[9px] font-bold ${
                  validationPassed
                    ? "bg-cyan-50 text-cyan-800"
                    : "bg-amber-50 text-amber-800"
                }`}>
                  Status Validasi: {validationPassed ? "LULUS" : "PERLU DITINJAU"}
                </span>
              </div>

              <div className="grid gap-2 border-b border-admin-border-soft p-3 sm:grid-cols-3 sm:px-4">
                <SummaryCard
                  label="Integritas Baris"
                  value={`${validRows.length}/${validatedRows.length} Valid`}
                  note={`${invalidRows} baris perlu ditinjau`}
                  accent={invalidRows === 0}
                />
                <SummaryCard
                  label="Kelengkapan Mandatory"
                  value={mappingErrors.length === 0 ? "Lengkap" : `${mappingErrors.length} Isu`}
                  note={mappingErrors[0] ?? "Field primer sudah terpetakan"}
                />
                <SummaryCard
                  label="Penyesuaian Skema"
                  value={invalidRows === 0 ? "0 Peringatan" : `${invalidRows} Peringatan`}
                  note="Periksa nilai yang ditandai sebelum menyimpan"
                />
              </div>

              <div className="p-3 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-lg bg-admin-neutral-muted px-3 py-2">
                  <h3 className="text-[10px] font-bold text-admin-primary">
                    Pratinjau Sampel 3 Baris Pertama Ter-parsing
                  </h3>
                  <span className="text-[9px] font-semibold text-admin-text-muted">
                    Baris {validatedRows.length > 0 ? 1 : 0}–{Math.min(validatedRows.length, 3)} dari {validatedRows.length}
                  </span>
                </div>
                <div className="divide-y divide-admin-border-soft rounded-b-lg border border-admin-border-soft border-t-0">
                  {validatedRows.slice(0, 3).map((item, index) => (
                    <div key={`${item.row.sheetName}-${item.row.rowNumber}-${index}`} className="flex flex-wrap items-center justify-between gap-3 p-3">
                      <div className="flex min-w-0 items-start gap-2">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-admin-primary text-[9px] font-bold text-white">
                          #{index + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[10px] font-bold text-admin-primary">
                            {item.name || "Nama belum tersedia"}
                          </p>
                          <p className="mt-0.5 truncate text-[9px] text-admin-text-muted">
                            SKU: {item.sku || "Otomatis"} · Kat: {item.category || item.row.sheetName}
                            {getMappedText(item.row, "subcategory", mapping)
                              ? ` · Sub: ${getMappedText(item.row, "subcategory", mapping)}`
                              : ""}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-[10px] font-bold text-admin-primary">{item.priceLabel}</span>
                        {item.issues.length === 0 ? (
                          <span className="rounded-full bg-cyan-50 px-2 py-1 text-[9px] font-bold text-cyan-800">
                            Siap Impor
                          </span>
                        ) : (
                          <span className="max-w-32 rounded-full bg-amber-50 px-2 py-1 text-[9px] font-bold text-amber-800" title={item.issues.join(" ")}>
                            {item.issues[0]}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                  {validatedRows.length === 0 && (
                    <p className="p-4 text-center text-[9px] text-admin-text-muted">
                      Tidak ada baris untuk ditampilkan.
                    </p>
                  )}
                </div>
                <details className="mt-3 rounded-lg border border-admin-border-soft">
                  <summary className="cursor-pointer px-3 py-2 text-[10px] font-semibold text-admin-primary">
                    Lihat seluruh kolom dari sampel
                  </summary>
                  <div className="overflow-x-auto border-t border-admin-border-soft">
                    <table className="min-w-max text-left text-[9px]">
                      <thead className="bg-admin-neutral-muted text-[9px] font-bold uppercase text-admin-text-muted">
                        <tr>
                          <th className="whitespace-nowrap px-3 py-2">Sheet / Baris</th>
                          {parsed.headers.map((header) => (
                            <th key={header} className="max-w-48 px-3 py-2">{header}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-admin-border-soft">
                        {validatedRows.slice(0, 3).map((item, index) => (
                          <tr key={`${item.row.sheetName}-${item.row.rowNumber}-${index}`}>
                            <td className="whitespace-nowrap px-3 py-2 text-admin-text-muted">
                              {item.row.sheetName} / {item.row.rowNumber}
                            </td>
                            {parsed.headers.map((header) => (
                              <td key={header} className="max-w-64 whitespace-pre-wrap break-words px-3 py-2 text-admin-text">
                                {formatPreviewCell(item.row.values[header])}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </div>

              {error && (
                <p role="alert" className="mx-4 mb-3 rounded-lg bg-red-50 p-3 text-xs font-medium text-red-700">{error}</p>
              )}
              <div className="flex flex-col-reverse justify-between gap-3 border-t border-admin-border-soft p-4 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-admin-border bg-admin-surface px-4 py-2 text-xs font-bold text-admin-text transition hover:bg-admin-neutral-muted"
                >
                  <ArrowLeft size={15} /> Kembali ke Unggah Berkas
                </button>
                <button
                  type="button"
                  onClick={() => void continueToConfirmation()}
                  disabled={loadingExistingProducts || mappingErrors.length > 0 || validRows.length === 0}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-admin-primary px-5 py-2 text-xs font-bold text-white transition hover:bg-admin-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loadingExistingProducts ? (
                    <>
                      <Loader2 size={15} className="animate-spin" />
                      Memuat data produk...
                    </>
                  ) : (
                    <>
                      Lanjutkan ke Pratinjau &amp; Konfirmasi ({validRows.length} Baris)
                      <ArrowRight size={15} />
                    </>
                  )}
                </button>
              </div>
            </section>
          </div>

          <aside className="space-y-4">
            <section className="rounded-2xl border border-admin-border bg-admin-surface p-4 shadow-sm">
              <h2 className="flex items-center gap-2 text-sm font-bold text-admin-primary">
                <Database size={16} className="text-cyan-700" />
                Statistik Batch Import
              </h2>
              <div className="mt-3 space-y-2">
                <div className="flex items-center justify-between gap-2 rounded-md bg-admin-neutral-muted px-2.5 py-2">
                  <span className="text-[9px] text-admin-text-muted">Nama Berkas</span>
                  <span className="max-w-36 truncate text-[9px] font-bold text-admin-primary" title={file?.name}>
                    {file?.name ?? "-"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-md bg-admin-neutral-muted px-2.5 py-2">
                  <span className="text-[9px] text-admin-text-muted">Ukuran &amp; Muatan</span>
                  <span className="text-right text-[9px] font-bold text-admin-primary">
                    {file ? `${(file.size / (1024 * 1024)).toFixed(1)} MB` : "-"} ({parsed.rows.length} Baris)
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-md bg-admin-neutral-muted px-2.5 py-2">
                  <span className="text-[9px] text-admin-text-muted">Estimasi Nilai Batch</span>
                  <span className="text-right text-[11px] font-black text-admin-primary">
                    {formatCompactRupiah(estimatedTotal)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-md bg-admin-neutral-muted px-2.5 py-2">
                  <span className="text-[9px] text-admin-text-muted">Waktu Pemeriksaan</span>
                  <span className="text-[9px] font-bold text-cyan-800">
                    {processingTimeMs === null
                      ? "Memproses..."
                      : processingTimeMs < 1000
                        ? "<1 detik"
                        : `${(processingTimeMs / 1000).toFixed(1)} detik`}
                  </span>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-admin-border bg-admin-surface p-4 shadow-sm">
              <h2 className="flex items-center gap-2 text-sm font-bold text-admin-primary">
                <ShieldCheck size={16} className="text-cyan-700" />
                Aturan &amp; Standar Validasi Skema
              </h2>
              <ul className="mt-3 space-y-3 text-[9px] leading-5 text-admin-text-muted">
                <li className="flex gap-2">
                  <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-cyan-700" />
                  <span><strong className="text-admin-primary">Format Nilai Harga</strong><br />Angka numerik murni tanpa simbol mata uang agar mudah diproses.</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-cyan-700" />
                  <span><strong className="text-admin-primary">Validasi 4 Kategori Resmi</strong><br />Bahan Baku, Peralatan, Perawatan, dan Perizinan.</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-cyan-700" />
                  <span><strong className="text-admin-primary">Cek Duplikasi SKU</strong><br />SKU diperiksa untuk duplikasi dalam file sebelum proses simpan.</span>
                </li>
                <li className="flex gap-2">
                  <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-cyan-700" />
                  <span><strong className="text-admin-primary">Standardisasi Satuan (UOM)</strong><br />Gunakan unit yang konsisten, seperti kg, unit, atau karton.</span>
                </li>
              </ul>
            </section>
          </aside>
        </div>
      )}

      {step === 3 && parsed && (
        <div className="space-y-4">
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(260px,.8fr)]">
            <div className="space-y-4">
              <section className="rounded-2xl border border-admin-border bg-admin-surface p-4 shadow-sm sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-admin-primary">Ringkasan Import &amp; Update Data</h2>
                    <p className="mt-1 text-[10px] text-admin-text-muted">Data existing dicocokkan berdasarkan SKU, lalu nama dan kategori.</p>
                  </div>
                  <span className="rounded-full bg-admin-neutral-muted px-3 py-1.5 text-[9px] font-bold text-admin-primary">
                    {checksum ? `Batch Import #${checksum.slice(0, 8).toUpperCase()}` : "Batch Import"}
                  </span>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <SummaryCard label="Produk Baru" value={String(previewGroups.newRows.filter(({ item }) => item.issues.length === 0).length)} note="Akan ditambahkan" />
                  <SummaryCard label="Produk Diperbarui" value={String(previewGroups.updateRows.filter(({ item }) => item.issues.length === 0).length)} note="SKU/nama cocok" />
                  <SummaryCard label="Distribusi Kategori" value={String(categoryCounts.length)} note="Kategori terdeteksi" />
                  <SummaryCard label="Status Validasi" value={invalidRows === 0 ? "100%" : `${validRows.length}/${validatedRows.length}`} note={invalidRows === 0 ? "Lolos validasi awal" : `${invalidRows} baris perlu ditinjau`} accent />
                </div>
                <div className="mt-4 rounded-xl border border-admin-border-soft p-3">
                  <div className="flex items-center justify-between text-[9px] font-semibold text-admin-text-muted">
                    <span>Komposisi SKU per Kategori Operasional</span>
                    <span>{validatedRows.length} SKU / {validatedRows.length} baris</span>
                  </div>
                  <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-admin-neutral-muted">
                    {categoryCounts.map(([category, count], index) => (
                      <div
                        key={category}
                        title={`${category}: ${count} SKU`}
                        className={index % 2 === 0 ? "bg-admin-primary" : "bg-cyan-600"}
                        style={{ width: `${validatedRows.length ? (count / validatedRows.length) * 100 : 0}%` }}
                      />
                    ))}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                    {categoryCounts.map(([category, count], index) => (
                      <span key={category} className="flex items-center gap-1 text-[9px] text-admin-text-muted">
                        <span className={`h-1.5 w-1.5 rounded-full ${index % 2 === 0 ? "bg-admin-primary" : "bg-cyan-600"}`} />
                        {category}: {count} SKU
                      </span>
                    ))}
                  </div>
                </div>
              </section>

              <ProductPreviewTable
                title={`Produk Baru (${previewGroups.newRows.length})`}
                rows={previewGroups.newRows}
                mapping={mapping}
                type="new"
              />
              <ProductPreviewTable
                title={`Update Produk Existing (${previewGroups.updateRows.length})`}
                rows={previewGroups.updateRows}
                mapping={mapping}
                type="update"
              />
              <p className="px-1 text-[9px] text-admin-text-muted">
                Data harga dan SKU akan divalidasi ulang di server saat konfirmasi.
              </p>
            </div>

            <aside className="space-y-4">
              <section className="rounded-2xl border border-admin-border bg-admin-surface p-4 shadow-sm">
                <h2 className="flex items-center gap-2 text-sm font-bold text-admin-primary">
                  <ShieldCheck size={17} className="text-cyan-700" />
                  Audit Log &amp; Catatan Keamanan
                </h2>
                <div className="mt-3 space-y-2 text-[9px]">
                  <div className="rounded-lg bg-admin-neutral-muted p-3">
                    <p className="text-admin-text-muted">File sumber</p>
                    <p className="mt-1 break-all font-semibold text-admin-text">{file?.name}</p>
                  </div>
                  <div className="rounded-lg bg-admin-neutral-muted p-3">
                    <p className="text-admin-text-muted">Waktu validasi</p>
                    <p className="mt-1 font-semibold text-admin-text">
                      {validatedAt ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(validatedAt) : "-"}
                    </p>
                  </div>
                  <div className="rounded-lg bg-cyan-50 p-3">
                    <p className="flex items-center gap-1 font-semibold text-cyan-900"><BadgeCheck size={12} /> SHA-256 file sumber</p>
                    <p className="mt-1 break-all font-mono text-[8px] text-cyan-900">
                      {checksum || "Tidak tersedia pada konteks ini."}
                    </p>
                  </div>
                  <p className="flex items-start gap-1.5 leading-4 text-admin-text-muted">
                    <Info size={12} className="mt-0.5 shrink-0 text-admin-tertiary" />
                    Server akan memeriksa ulang hak akses, SKU, kategori, harga, dan ukuran file sebelum menyimpan.
                  </p>
                </div>
              </section>

              <section className="rounded-2xl border border-admin-border bg-admin-surface p-4 shadow-sm">
                <h2 className="flex items-center gap-2 text-sm font-bold text-admin-primary">
                  <Database size={16} className="text-admin-tertiary" />
                  Dampak Pembaruan Katalog
                </h2>
                <div className="mt-3 rounded-lg bg-admin-neutral-muted p-3">
                  <p className="text-[9px] text-admin-text-muted">Produk dalam pratinjau</p>
                  <p className="mt-1 text-base font-black text-admin-primary">
                    {previewGroups.newRows.length} baru · {previewGroups.updateRows.length} update
                  </p>
                  <p className="mt-1 text-[9px] text-admin-text-muted">
                    SKU baru akan ditambahkan; kecocokan SKU/nama-kategori akan memperbarui produk yang ada.
                  </p>
                </div>
                {invalidRows > 0 && (
                  <p className="mt-2 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-[9px] leading-4 text-amber-900">
                    <CircleAlert size={14} className="mt-0.5 shrink-0" />
                    {invalidRows} baris memiliki peringatan awal. Server tetap akan memberikan rincian baris yang gagal.
                  </p>
                )}
              </section>
            </aside>
          </div>

          {error && (
            <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs font-medium text-red-700">{error}</p>
          )}
          {result && (
            <section className="rounded-xl border border-cyan-200 bg-cyan-50 p-4">
              <h2 className="flex items-center gap-2 text-sm font-bold text-cyan-900">
                <CheckCircle2 size={17} />
                Hasil Import Selesai
              </h2>
              <p className="mt-2 text-xs text-cyan-900">
                {result.produkBaru ?? 0} produk baru · {Math.max(0, result.berhasil - (result.produkBaru ?? 0))} produk existing diproses · {result.dataBerubah ?? 0} produk berubah · {result.dilewati ?? 0} dilewati · {result.gagal} gagal dari {result.total} baris.
              </p>
              {result.detailGagal && result.detailGagal.length > 0 && (
                <div className="mt-3 max-h-36 space-y-1 overflow-y-auto border-t border-cyan-200 pt-2 text-[10px] text-red-700">
                  {result.detailGagal.slice(0, 10).map((item, index) => (
                    <p key={`${item.sheet}-${item.baris}-${index}`}>
                      {item.sheet ? `${item.sheet}, ` : ""}baris {item.baris}: {item.pesan}
                    </p>
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={removeFile}
                className="mt-3 rounded-lg bg-admin-primary px-4 py-2 text-[10px] font-bold text-white hover:bg-admin-primary-hover"
              >
                Import File Lain
              </button>
            </section>
          )}

          {!result && (
            <div className="flex flex-col-reverse justify-between gap-3 rounded-xl border border-admin-border bg-admin-surface p-3 shadow-sm sm:flex-row sm:items-center sm:p-4">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  disabled={saving}
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-admin-border bg-admin-neutral-muted px-4 py-2 text-xs font-bold text-admin-text transition hover:bg-admin-border-soft disabled:opacity-50"
                >
                  <ArrowLeft size={15} /> Kembali ke Pemetaan Kolom
                </button>
                <button
                  type="button"
                  onClick={removeFile}
                  disabled={saving}
                  className="min-h-10 px-3 py-2 text-xs font-medium text-admin-text-muted hover:text-admin-text disabled:opacity-50"
                >
                  Batal
                </button>
              </div>
              <button
                type="button"
                onClick={() => void confirmImport()}
                disabled={saving || validRows.length === 0}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-admin-primary px-5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-admin-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
                {saving ? "Memproses Data..." : `Konfirmasi Import & Update (${validRows.length} SKU)`}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

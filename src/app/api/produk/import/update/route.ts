import { randomBytes, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  getSheetCategory,
  getUpdateCell,
  getUpdateText,
  MAX_UPDATE_FILE_SIZE,
  normalizeUpdateHeader,
  parseProductUpdateRows,
  parseUpdatePrice,
  type ProductUpdateRow,
} from "@/lib/product-update-import";

export const dynamic = "force-dynamic";

type UpdateScope = "price_status" | "complete";
type UpdatePatch = {
  jenis_harga?: string;
  harga?: number | null;
  harga_min?: number | null;
  harga_max?: number | null;
  kategori_id?: number;
  subkategori_id?: number | null;
  subkategori_name?: string;
  deskripsi?: string;
  satuan?: string;
  foto_url?: string;
  stok?: number;
  tersedia?: boolean;
  informasi_gizi?: Record<string, number>;
};
type StagedUpdate = {
  productId: number;
  sku: string;
  productName: string;
  expectedVersion: string;
  patch: UpdatePatch;
};
type ChangePreview = {
  field: string;
  before: string;
  after: string;
};
type PreviewRow = {
  rowNumber: number;
  sheetName: string;
  sku: string;
  productName: string;
  status: "berubah" | "tetap" | "dilewati" | "perlu_diperbaiki";
  changes: ChangePreview[];
  message?: string;
};

const categoryAliases = [
  ["Bahan Baku", "Bahan Baku & Food Supplies"],
  ["Peralatan", "Peralatan Dapur"],
  ["Perizinan", "Perizinan & Legalitas"],
  ["Perawatan", "Perawatan & Maintenance"],
];
const previewLifetimeMs = 2 * 60 * 60 * 1000;

function errorResponse(error: unknown) {
  if (error instanceof Error && error.message === "UNAUTHORIZED") {
    return NextResponse.json({ error: "Tidak berizin." }, { status: 401 });
  }
  console.error("Bulk update produk error:", error);
  return NextResponse.json(
    {
      error:
        error instanceof Error
          ? error.message
          : "Gagal memproses update produk.",
    },
    { status: 500 }
  );
}

function cellHasValue(value: unknown): boolean {
  return value !== undefined && String(value ?? "").trim() !== "";
}

function priceText(value: unknown): string {
  const amount =
    value && typeof value === "object" && "toNumber" in value
      ? Number((value as { toNumber: () => number }).toNumber())
      : Number(value ?? 0);
  return amount > 0
    ? `Rp ${new Intl.NumberFormat("id-ID").format(amount)}`
    : "-";
}

function toJsonRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function valueToText(value: unknown): string {
  if (value === null || value === undefined || value === "") return "-";
  if (typeof value === "boolean") return value ? "Aktif" : "Nonaktif";
  if (typeof value === "object" && "toNumber" in value) {
    return priceText(value);
  }
  return String(value);
}

function getCategoryId(
  name: string,
  categories: Array<{ id: number; nama_kategori: string }>
): number | undefined {
  const normalizedName = normalizeUpdateHeader(name);
  const aliases = categoryAliases.find((group) =>
    group.some((alias) => normalizeUpdateHeader(alias) === normalizedName)
  );
  const accepted = aliases?.map(normalizeUpdateHeader) ?? [normalizedName];
  return categories.find((category) =>
    accepted.includes(normalizeUpdateHeader(category.nama_kategori))
  )?.id;
}

function parseAvailability(value: unknown): boolean | null {
  if (!cellHasValue(value)) return null;
  const normalized = normalizeUpdateHeader(String(value));
  if (["true", "aktif", "ya", "yes", "1"].includes(normalized)) return true;
  if (["false", "nonaktif", "tidak", "no", "0"].includes(normalized)) {
    return false;
  }
  return null;
}

function formatFieldValue(field: string, value: unknown): string {
  if (field.startsWith("Harga")) return priceText(value);
  if (field === "Status") return valueToText(value);
  return valueToText(value);
}

function serializeProduct(product: {
  kategori_id: number | null;
  subkategori_id: number | null;
  kode_produk: string;
  nama_produk: string;
  slug: string;
  deskripsi: string;
  informasi_gizi: Prisma.JsonValue;
  jenis_harga: string;
  harga: Prisma.Decimal | null;
  harga_min: Prisma.Decimal | null;
  harga_max: Prisma.Decimal | null;
  stok: number | null;
  satuan: string;
  foto_url: string | null;
  tersedia: boolean;
}) {
  return {
    kategori_id: product.kategori_id,
    subkategori_id: product.subkategori_id,
    kode_produk: product.kode_produk,
    nama_produk: product.nama_produk,
    slug: product.slug,
    deskripsi: product.deskripsi,
    informasi_gizi: product.informasi_gizi,
    jenis_harga: product.jenis_harga,
    harga: product.harga?.toString() ?? null,
    harga_min: product.harga_min?.toString() ?? null,
    harga_max: product.harga_max?.toString() ?? null,
    stok: product.stok,
    satuan: product.satuan,
    foto_url: product.foto_url,
    tersedia: product.tersedia,
  };
}

function snapshotModelsUnavailable() {
  return (
    typeof prisma.bulk_update_batch?.findFirst !== "function" ||
    typeof prisma.bulk_update_snapshot_item?.findMany !== "function"
  );
}

export async function GET() {
  try {
    await requireAdmin();
    if (snapshotModelsUnavailable()) {
      return NextResponse.json(
        {
          error:
            "Prisma Client belum memuat model snapshot. Jalankan prisma generate lalu mulai ulang server.",
        },
        { status: 503 }
      );
    }
    const batch = await prisma.bulk_update_batch.findFirst({
      where: { status: { in: ["ready", "partial"] } },
      orderBy: { committed_at: "desc" },
      select: {
        id: true,
        restore_code: true,
        status: true,
        scope: true,
        total_skus: true,
        changed_skus: true,
        committed_at: true,
        _count: { select: { snapshot_items: true } },
      },
    });
    return NextResponse.json({
      restorePoint: batch
        ? {
            batchId: batch.id,
            restoreCode: batch.restore_code,
            status: batch.status,
            scope: batch.scope,
            totalSkus: batch.total_skus,
            changedSkus: batch.changed_skus,
            snapshotCount: batch._count.snapshot_items,
            createdAt: batch.committed_at,
          }
        : null,
    });
  } catch (error) {
    return errorResponse(error);
  }
}

async function buildPreview(rows: ProductUpdateRow[], scope: UpdateScope) {
  const [categories, subcategories, products] = await Promise.all([
    prisma.kategori.findMany({
      select: { id: true, nama_kategori: true },
    }),
    prisma.subkategori.findMany({
      select: { id: true, kategori_id: true, nama_subkategori: true },
    }),
    prisma.produk.findMany({
      include: {
        kategori: { select: { nama_kategori: true } },
        subkategori: { select: { nama_subkategori: true } },
      },
    }),
  ]);
  const productsBySku = new Map(
    products.map((product) => [product.kode_produk.toLowerCase(), product])
  );
  const skuCounts = new Map<string, number>();
  for (const row of rows) {
    const sku = getUpdateText(row, "Kode SKU", "Kode Produk", "SKU");
    if (sku) skuCounts.set(sku.toLowerCase(), (skuCounts.get(sku.toLowerCase()) ?? 0) + 1);
  }

  const stagedUpdates: StagedUpdate[] = [];
  const previewRows: PreviewRow[] = [];
  let duplicateSkuCount = 0;
  let missingSkuCount = 0;
  let notFoundCount = 0;
  let unchangedCount = 0;
  let invalidCount = 0;
  let priceChanges = 0;
  let categoryChanges = 0;
  let subcategoryChanges = 0;

  for (const row of rows) {
    const sku = getUpdateText(row, "Kode SKU", "Kode Produk", "SKU");
    const nameFromFile = getUpdateText(row, "Nama Barang", "Nama Produk");
    const preview: PreviewRow = {
      rowNumber: row.rowNumber,
      sheetName: row.sheetName,
      sku,
      productName: nameFromFile || "-",
      status: "tetap",
      changes: [],
    };

    if (!sku) {
      missingSkuCount++;
      invalidCount++;
      preview.status = "perlu_diperbaiki";
      preview.message = "Kode SKU wajib diisi.";
      previewRows.push(preview);
      continue;
    }
    if ((skuCounts.get(sku.toLowerCase()) ?? 0) > 1) {
      duplicateSkuCount++;
      invalidCount++;
      preview.status = "perlu_diperbaiki";
      preview.message = "SKU muncul lebih dari satu kali di file.";
      previewRows.push(preview);
      continue;
    }

    const product = productsBySku.get(sku.toLowerCase());
    if (!product) {
      notFoundCount++;
      preview.status = "dilewati";
      preview.message = "SKU tidak ditemukan di katalog.";
      previewRows.push(preview);
      continue;
    }
    preview.productName = product.nama_produk;
    const patch: UpdatePatch = {};
    const addChange = (field: string, before: unknown, after: unknown) => {
      preview.changes.push({
        field,
        before: formatFieldValue(field, before),
        after: formatFieldValue(field, after),
      });
    };

    const hasPriceInput = [
      "Harga Tetap (IDR)",
      "Harga Jual",
      "Harga",
      "Harga Minimal (IDR)",
      "Harga Minimal",
      "Harga Minimum",
      "Harga Maksimal (IDR)",
      "Harga Maksimal",
      "Harga Maksimum",
    ].some((header) =>
      cellHasValue(getUpdateCell(row, header))
    );
    if (hasPriceInput) {
      const fixedRaw = getUpdateCell(row, "Harga Tetap (IDR)", "Harga Jual", "Harga");
      const minRaw = getUpdateCell(row, "Harga Minimal (IDR)", "Harga Minimal", "Harga Minimum");
      const maxRaw = getUpdateCell(row, "Harga Maksimal (IDR)", "Harga Maksimal", "Harga Maksimum");
      const typeRaw = normalizeUpdateHeader(getUpdateText(row, "Jenis Harga", "Tipe Harga"));
      const priceType =
        typeRaw === "rentang" || typeRaw === "hargarentang"
          ? "rentang"
          : typeRaw === "tetap" || typeRaw === "hargatetap"
            ? "tetap"
            : cellHasValue(minRaw) || cellHasValue(maxRaw)
              ? "rentang"
              : "tetap";
      const fixed = parseUpdatePrice(fixedRaw);
      const min = parseUpdatePrice(minRaw);
      const max = parseUpdatePrice(maxRaw);
      if (
        (priceType === "tetap" &&
          (fixed === null || !Number.isFinite(fixed) || fixed <= 0)) ||
        (priceType === "rentang" &&
          (min === null ||
            max === null ||
            !Number.isFinite(min) ||
            !Number.isFinite(max) ||
            min <= 0 ||
            max < min))
      ) {
        invalidCount++;
        preview.status = "perlu_diperbaiki";
        preview.message = "Nilai harga tetap/rentang tidak valid.";
        previewRows.push(preview);
        continue;
      }

      const nextPrice =
        priceType === "tetap"
          ? { jenis_harga: "tetap", harga: fixed, harga_min: null, harga_max: null }
          : { jenis_harga: "rentang", harga: null, harga_min: min, harga_max: max };
      if (
        product.jenis_harga !== nextPrice.jenis_harga ||
        Number(product.harga ?? 0) !== Number(nextPrice.harga ?? 0) ||
        Number(product.harga_min ?? 0) !== Number(nextPrice.harga_min ?? 0) ||
        Number(product.harga_max ?? 0) !== Number(nextPrice.harga_max ?? 0)
      ) {
        Object.assign(patch, nextPrice);
        addChange(
          "Harga B2B",
          product.jenis_harga === "rentang"
            ? `${priceText(product.harga_min)} - ${priceText(product.harga_max)}`
            : product.harga,
          priceType === "rentang"
            ? `${priceText(min)} - ${priceText(max)}`
            : fixed
        );
        priceChanges++;
      }
    }

    const availabilityCell = getUpdateCell(row, "Tersedia", "Status");
    if (cellHasValue(availabilityCell)) {
      const availability = parseAvailability(availabilityCell);
      if (availability === null) {
        invalidCount++;
        preview.status = "perlu_diperbaiki";
        preview.message = 'Status harus berisi TRUE/FALSE atau Aktif/Nonaktif.';
        previewRows.push(preview);
        continue;
      }
      if (availability !== product.tersedia) {
        patch.tersedia = availability;
        addChange("Status", product.tersedia, availability);
      }
    }

    if (scope === "complete") {
      const categoryCell = getUpdateText(row, "Kategori", "Kategori Produk");
      const categoryName = categoryCell || getSheetCategory(row.sheetName) || "";
      if (categoryName) {
        const categoryId = getCategoryId(categoryName, categories);
        if (!categoryId) {
          invalidCount++;
          preview.status = "perlu_diperbaiki";
          preview.message = `Kategori "${categoryName}" tidak tersedia di katalog.`;
          previewRows.push(preview);
          continue;
        }
        if (categoryId !== product.kategori_id) {
          patch.kategori_id = categoryId;
          addChange("Kategori", product.kategori?.nama_kategori, categoryName);
          categoryChanges++;
          if (!getUpdateText(row, "Subkategori", "Sub Kategori") && product.subkategori_id) {
            patch.subkategori_id = null;
            addChange("Subkategori", product.subkategori?.nama_subkategori, "-");
          }
        }
      }

      const subcategoryName = getUpdateText(row, "Subkategori", "Sub Kategori");
      if (subcategoryName) {
        const targetCategoryId = patch.kategori_id ?? product.kategori_id;
        const subcategory = subcategories.find(
          (item) =>
            item.kategori_id === targetCategoryId &&
            normalizeUpdateHeader(item.nama_subkategori) ===
              normalizeUpdateHeader(subcategoryName)
        );
        const sameSubcategory =
          subcategory?.id === product.subkategori_id ||
          (!subcategory && !product.subkategori_id && !product.subkategori);
        if (!sameSubcategory) {
          if (subcategory) patch.subkategori_id = subcategory.id;
          else patch.subkategori_name = subcategoryName;
          addChange("Subkategori", product.subkategori?.nama_subkategori, subcategoryName);
          subcategoryChanges++;
        }
      }

      const description = getUpdateText(row, "Deskripsi Lengkap", "Deskripsi", "Description");
      if (description && description !== product.deskripsi) {
        if (description.length > 65_535) {
          invalidCount++;
          preview.status = "perlu_diperbaiki";
          preview.message = "Deskripsi melebihi batas panjang yang diizinkan.";
          previewRows.push(preview);
          continue;
        }
        patch.deskripsi = description;
        addChange("Deskripsi", product.deskripsi, description);
      }

      const unit = getUpdateText(row, "Satuan Produk", "Satuan", "Unit", "UOM");
      if (unit && unit !== product.satuan) {
        if (unit.length > 40) {
          invalidCount++;
          preview.status = "perlu_diperbaiki";
          preview.message = "Satuan maksimal 40 karakter.";
          previewRows.push(preview);
          continue;
        }
        patch.satuan = unit;
        addChange("Satuan", product.satuan, unit);
      }

      const photo = getUpdateText(row, "Foto URL", "URL Foto", "Foto");
      if (photo && photo !== product.foto_url) {
        if (photo.length > 500) {
          invalidCount++;
          preview.status = "perlu_diperbaiki";
          preview.message = "Foto URL maksimal 500 karakter.";
          previewRows.push(preview);
          continue;
        }
        patch.foto_url = photo;
        addChange("Foto URL", product.foto_url, photo);
      }

      const stockCell = getUpdateCell(row, "Stok", "Stok Awal", "Jumlah Barang");
      if (cellHasValue(stockCell)) {
        const stock = parseUpdatePrice(stockCell);
        if (
          stock === null ||
          !Number.isInteger(stock) ||
          stock < 0 ||
          stock > 4_294_967_295
        ) {
          invalidCount++;
          preview.status = "perlu_diperbaiki";
          preview.message = "Stok harus berupa bilangan bulat nol atau lebih.";
          previewRows.push(preview);
          continue;
        }
        if (stock !== product.stok) {
          patch.stok = stock;
          addChange("Stok", product.stok, stock);
        }
      }

      const nutritionHeaders = [
        ["kalori", "Kalori"],
        ["protein", "Protein"],
        ["karbohidrat", "Karbohidrat"],
        ["lemak", "Lemak"],
      ] as const;
      const nutritionInput = nutritionHeaders.filter(([, header]) =>
        cellHasValue(getUpdateCell(row, header))
      );
      if (nutritionInput.length > 0) {
        const currentNutrition = toJsonRecord(product.informasi_gizi);
        const nextNutrition: Record<string, number> = {};
        for (const [key, header] of nutritionInput) {
          const value = parseUpdatePrice(getUpdateCell(row, header));
          if (value === null || !Number.isFinite(value) || value < 0) {
            invalidCount++;
            preview.status = "perlu_diperbaiki";
            preview.message = "Informasi gizi harus berupa angka nol atau lebih.";
            break;
          }
          nextNutrition[key] = value;
        }
        if (preview.status === "perlu_diperbaiki") {
          previewRows.push(preview);
          continue;
        }
        const mergedNutrition = { ...currentNutrition, ...nextNutrition };
        if (
          nutritionInput.some(
            ([key]) => Number(currentNutrition[key] ?? 0) !== nextNutrition[key]
          )
        ) {
          patch.informasi_gizi = Object.fromEntries(
            Object.entries(mergedNutrition).map(([key, value]) => [
              key,
              Number(value) || 0,
            ])
          );
          addChange("Informasi gizi", "Nilai sebelumnya", "Nilai diperbarui");
        }
      }
    }

    if (preview.changes.length > 0) {
      preview.status = "berubah";
      stagedUpdates.push({
        productId: product.id,
        sku,
        productName: product.nama_produk,
        expectedVersion: product.diperbarui_pada.toISOString(),
        patch,
      });
    } else {
      unchangedCount++;
      preview.status = "tetap";
    }
    previewRows.push(preview);
  }

  return {
    stagedUpdates,
    previewRows,
    summary: {
      totalSkus: rows.length,
      matchedSkus: rows.length - notFoundCount - missingSkuCount - duplicateSkuCount,
      changedSkus: stagedUpdates.length,
      priceChanges,
      categoryChanges,
      subcategoryChanges,
      duplicateSkuCount,
      missingSkuCount,
      notFoundCount,
      unchangedCount,
      invalidCount,
    },
  };
}

export async function POST(request: Request) {
  try {
    await requireAdmin();
    if (snapshotModelsUnavailable()) {
      return NextResponse.json(
        {
          error:
            "Prisma Client belum memuat model snapshot. Jalankan prisma generate lalu mulai ulang server.",
        },
        { status: 503 }
      );
    }
    const contentType = request.headers.get("content-type") ?? "";

    if (contentType.includes("application/json")) {
      const payload = (await request.json()) as { action?: string; batchId?: string };
      if (payload.action !== "commit" || !payload.batchId) {
        return NextResponse.json({ error: "Permintaan commit tidak valid." }, { status: 400 });
      }
      return await commitPreview(payload.batchId);
    }

    const formData = await request.formData();
    const file = formData.get("file");
    const scope = formData.get("scope");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Pilih file update terlebih dahulu." }, { status: 400 });
    }
    if (file.size > MAX_UPDATE_FILE_SIZE) {
      return NextResponse.json({ error: "Ukuran file maksimal 20 MB." }, { status: 400 });
    }
    if (scope !== "price_status" && scope !== "complete") {
      return NextResponse.json({ error: "Ruang lingkup update tidak valid." }, { status: 400 });
    }
    const extension = file.name.split(".").pop()?.toLowerCase();
    if (!["xlsx", "xls", "csv"].includes(extension ?? "")) {
      return NextResponse.json({ error: "Format file harus XLSX, XLS, atau CSV." }, { status: 400 });
    }

    const rows = parseProductUpdateRows(await file.arrayBuffer());
    const preview = await buildPreview(rows, scope);
    const id = randomUUID();
    const now = new Date();
    const restoreCode = `SNP-${now.toISOString().replace(/\D/g, "").slice(0, 14)}-${randomBytes(2).toString("hex").toUpperCase()}`;
    const batch = await prisma.bulk_update_batch.create({
      data: {
        id,
        restore_code: restoreCode,
        status: "preview",
        scope,
        preview_data: { stagedUpdates: preview.stagedUpdates } as Prisma.InputJsonValue,
        total_skus: preview.summary.totalSkus,
        changed_skus: preview.summary.changedSkus,
        expires_at: new Date(now.getTime() + previewLifetimeMs),
      },
      select: { id: true, restore_code: true, expires_at: true },
    });
    const changedPreviewRows = preview.previewRows
      .filter((row) => row.status === "berubah" && row.changes.length > 0)
      .sort(
        (left, right) =>
          Number(right.changes.some((change) => change.field === "Harga B2B")) -
          Number(left.changes.some((change) => change.field === "Harga B2B"))
      );
    const validationIssues = preview.previewRows.filter(
      (row) => row.status === "perlu_diperbaiki"
    );

    return NextResponse.json({
      batchId: batch.id,
      restoreCode: batch.restore_code,
      expiresAt: batch.expires_at,
      scope,
      summary: preview.summary,
      rows: changedPreviewRows.slice(0, 100),
      rowsTruncated: changedPreviewRows.length > 100,
      validationIssues: validationIssues.slice(0, 100),
      validationIssuesTruncated: validationIssues.length > 100,
      canCommit: preview.summary.invalidCount === 0,
    });
  } catch (error) {
    if (error instanceof Error && error.message !== "UNAUTHORIZED") {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return errorResponse(error);
  }
}

async function commitPreview(batchId: string) {
  const batch = await prisma.bulk_update_batch.findUnique({
    where: { id: batchId },
    select: {
      id: true,
      scope: true,
      status: true,
      expires_at: true,
      preview_data: true,
      total_skus: true,
    },
  });
  if (!batch || batch.status !== "preview") {
    return NextResponse.json({ error: "Pratinjau tidak ditemukan atau sudah digunakan." }, { status: 409 });
  }
  if (batch.expires_at <= new Date()) {
    await prisma.bulk_update_batch.update({
      where: { id: batch.id },
      data: { status: "expired" },
    });
    return NextResponse.json({ error: "Pratinjau kedaluwarsa. Unggah file kembali." }, { status: 410 });
  }

  const stored = toJsonRecord(batch.preview_data);
  const stagedUpdates = Array.isArray(stored.stagedUpdates)
    ? (stored.stagedUpdates as StagedUpdate[])
    : [];
  if (stagedUpdates.length === 0) {
    return NextResponse.json({ error: "Tidak ada perubahan valid untuk diterapkan." }, { status: 400 });
  }

  const currentProducts = await prisma.produk.findMany({
    where: { id: { in: stagedUpdates.map((item) => item.productId) } },
    select: { id: true, diperbarui_pada: true },
  });
  const currentVersions = new Map(
    currentProducts.map((product) => [product.id, product.diperbarui_pada.toISOString()])
  );
  const staleSkus = stagedUpdates
    .filter((item) => currentVersions.get(item.productId) !== item.expectedVersion)
    .map((item) => item.sku);
  if (staleSkus.length > 0) {
    return NextResponse.json({
      error: "Data katalog berubah setelah pratinjau. Buat pratinjau baru sebelum menerapkan.",
      staleSkus: staleSkus.slice(0, 100),
    }, { status: 409 });
  }

  const claimed = await prisma.bulk_update_batch.updateMany({
    where: { id: batch.id, status: "preview", expires_at: { gt: new Date() } },
    data: { status: "applying" },
  });
  if (claimed.count !== 1) {
    return NextResponse.json({ error: "Pratinjau sedang diproses atau sudah digunakan." }, { status: 409 });
  }

  let changed = 0;
  let failed = 0;
  const details: Array<{ sku: string; message: string }> = [];
  for (const staged of stagedUpdates) {
    try {
      await prisma.$transaction(async (transaction) => {
        const current = await transaction.produk.findUnique({
          where: { id: staged.productId },
          include: {
            kategori: { select: { nama_kategori: true } },
            subkategori: { select: { nama_subkategori: true } },
          },
        });
        if (!current || current.diperbarui_pada.toISOString() !== staged.expectedVersion) {
          throw new Error("Data produk berubah setelah pratinjau.");
        }

        const patch: UpdatePatch = { ...staged.patch };
        const subcategoryName =
          typeof patch.subkategori_name === "string"
            ? patch.subkategori_name
            : "";
        delete patch.subkategori_name;
        if (subcategoryName) {
          const categoryId =
            typeof patch.kategori_id === "number"
              ? patch.kategori_id
              : current.kategori_id;
          if (!categoryId) throw new Error("Kategori wajib tersedia untuk subkategori.");
          const subcategory = await transaction.subkategori.findMany({
            where: { kategori_id: categoryId },
            select: { id: true, nama_subkategori: true },
          });
          const matched = subcategory.find(
            (item) =>
              normalizeUpdateHeader(item.nama_subkategori) ===
              normalizeUpdateHeader(subcategoryName)
          );
          if (matched) {
            patch.subkategori_id = matched.id;
          } else {
            const baseSlug = subcategoryName
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "")
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, "-")
              .replace(/^-+|-+$/g, "")
              .slice(0, 191);
            let slug = baseSlug || "subkategori";
            let suffix = 2;
            while (
              await transaction.subkategori.findFirst({
                where: { kategori_id: categoryId, slug },
                select: { id: true },
              })
            ) {
              slug = `${baseSlug}-${suffix++}`;
            }
            const created = await transaction.subkategori.create({
              data: {
                kategori_id: categoryId,
                nama_subkategori: subcategoryName,
                slug,
              },
              select: { id: true },
            });
            patch.subkategori_id = created.id;
          }
        }

        const beforeData = serializeProduct(current);
        const updateData: Prisma.produkUncheckedUpdateInput = {};
        if (patch.jenis_harga !== undefined) updateData.jenis_harga = patch.jenis_harga;
        if (patch.harga !== undefined) updateData.harga = patch.harga;
        if (patch.harga_min !== undefined) updateData.harga_min = patch.harga_min;
        if (patch.harga_max !== undefined) updateData.harga_max = patch.harga_max;
        if (patch.kategori_id !== undefined) updateData.kategori_id = patch.kategori_id;
        if (patch.subkategori_id !== undefined) updateData.subkategori_id = patch.subkategori_id;
        if (patch.deskripsi !== undefined) updateData.deskripsi = patch.deskripsi;
        if (patch.satuan !== undefined) updateData.satuan = patch.satuan;
        if (patch.foto_url !== undefined) updateData.foto_url = patch.foto_url;
        if (patch.stok !== undefined) updateData.stok = patch.stok;
        if (patch.tersedia !== undefined) updateData.tersedia = patch.tersedia;
        if (patch.informasi_gizi !== undefined) {
          updateData.informasi_gizi =
            patch.informasi_gizi as Prisma.InputJsonValue;
        }

        const updated = await transaction.produk.update({
          where: { id: current.id },
          data: updateData,
          include: {
            kategori: { select: { nama_kategori: true } },
            subkategori: { select: { nama_subkategori: true } },
          },
        });
        await transaction.bulk_update_snapshot_item.create({
          data: {
            batch_id: batch.id,
            product_id: current.id,
            before_data: beforeData as Prisma.InputJsonValue,
            after_version: updated.diperbarui_pada,
          },
        });

        const priceChanged =
          current.jenis_harga !== updated.jenis_harga ||
          current.harga?.toString() !== updated.harga?.toString() ||
          current.harga_min?.toString() !== updated.harga_min?.toString() ||
          current.harga_max?.toString() !== updated.harga_max?.toString();
        const categoryChanged = current.kategori_id !== updated.kategori_id;
        const subcategoryChanged =
          current.subkategori_id !== updated.subkategori_id;
        const unitChanged = current.satuan !== updated.satuan;
        const descriptionChanged = current.deskripsi !== updated.deskripsi;
        if (priceChanged || categoryChanged || subcategoryChanged || unitChanged || descriptionChanged) {
          await transaction.riwayat_perubahan_harga.create({
            data: {
              produk_id: current.id,
              kode_produk: current.kode_produk,
              nama_produk: current.nama_produk,
              kategori_lama: current.kategori?.nama_kategori ?? null,
              kategori_baru: updated.kategori?.nama_kategori ?? null,
              subkategori_lama: current.subkategori?.nama_subkategori ?? null,
              subkategori_baru: updated.subkategori?.nama_subkategori ?? null,
              kategori_berubah: categoryChanged,
              subkategori_berubah: subcategoryChanged,
              satuan_lama: current.satuan,
              satuan_baru: updated.satuan,
              satuan_berubah: unitChanged,
              deskripsi_lama: current.deskripsi,
              deskripsi_baru: updated.deskripsi,
              deskripsi_berubah: descriptionChanged,
              jenis_harga_berubah: current.jenis_harga !== updated.jenis_harga,
              harga_berubah: priceChanged,
              jenis_harga_lama: current.jenis_harga,
              harga_lama: current.harga,
              harga_min_lama: current.harga_min,
              harga_max_lama: current.harga_max,
              jenis_harga_baru: updated.jenis_harga,
              harga_baru: updated.harga,
              harga_min_baru: updated.harga_min,
              harga_max_baru: updated.harga_max,
            },
          });
        }
      });
      changed++;
    } catch (error) {
      failed++;
      if (details.length < 100) {
        details.push({
          sku: staged.sku,
          message:
            error instanceof Error
              ? error.message
              : "Pembaruan SKU gagal.",
        });
      }
      if (error instanceof Error && error.message !== "Data produk berubah setelah pratinjau.") {
        console.error(`Bulk update gagal untuk SKU ${staged.sku}:`, error);
      }
    }
  }

  const status = failed === 0 ? "ready" : changed > 0 ? "partial" : "failed";
  await prisma.bulk_update_batch.update({
    where: { id: batch.id },
    data: {
      status,
      committed_at: new Date(),
      changed_skus: changed,
    },
  });

  return NextResponse.json({
    message: failed === 0 ? "Pembaruan massal selesai." : "Pembaruan selesai sebagian. Tinjau baris yang gagal.",
    batchId: batch.id,
    restoreCode: (await prisma.bulk_update_batch.findUnique({
      where: { id: batch.id },
      select: { restore_code: true },
    }))?.restore_code,
    status,
    totalSkus: batch.total_skus,
    changedSkus: changed,
    failedSkus: failed,
    details,
  });
}

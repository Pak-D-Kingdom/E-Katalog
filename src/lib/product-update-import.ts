import * as XLSX from "xlsx";

export const MAX_UPDATE_FILE_SIZE = 20 * 1024 * 1024;
export const MAX_UPDATE_ROWS = 10_000;

const categorySheets = [
  "Bahan Baku",
  "Bahan Baku & Food Supplies",
  "Peralatan",
  "Peralatan Dapur",
  "Perizinan",
  "Perizinan & Legalitas",
  "Perawatan",
  "Perawatan & Maintenance",
];

export type ProductUpdateRow = {
  sheetName: string;
  rowNumber: number;
  values: Record<string, unknown>;
};

export function normalizeUpdateHeader(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export function getUpdateCell(
  row: ProductUpdateRow,
  ...headerNames: string[]
): unknown {
  const acceptedHeaders = headerNames.map(normalizeUpdateHeader);
  for (const [header, value] of Object.entries(row.values)) {
    if (acceptedHeaders.includes(normalizeUpdateHeader(header))) return value;
  }
  return undefined;
}

export function getUpdateText(
  row: ProductUpdateRow,
  ...headerNames: string[]
): string {
  return String(getUpdateCell(row, ...headerNames) ?? "").trim();
}

export function parseUpdatePrice(value: unknown): number | null {
  if (value === null || value === undefined || String(value).trim() === "") {
    return null;
  }
  if (typeof value === "number") return Number.isFinite(value) ? value : NaN;

  let text = String(value)
    .trim()
    .replace(/^rp\.?\s*/i, "")
    .replace(/\s/g, "")
    .replace(/[^\d,.-]/g, "");
  if (!text) return NaN;

  const lastComma = text.lastIndexOf(",");
  const lastDot = text.lastIndexOf(".");
  if (lastComma !== -1 && lastDot !== -1) {
    text =
      lastComma > lastDot
        ? text.replace(/\./g, "").replace(",", ".")
        : text.replace(/,/g, "");
  } else if (lastComma !== -1) {
    const parts = text.split(",");
    text =
      parts.length > 2 || parts[parts.length - 1].length === 3
        ? text.replace(/,/g, "")
        : text.replace(",", ".");
  } else if (lastDot !== -1) {
    const parts = text.split(".");
    if (parts.length > 2 || parts[parts.length - 1].length === 3) {
      text = text.replace(/\./g, "");
    }
  }

  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : NaN;
}

export function parseProductUpdateRows(buffer: ArrayBuffer): ProductUpdateRow[] {
  const workbook = XLSX.read(buffer, { type: "array" });
  const rows: ProductUpdateRow[] = [];

  for (const sheetName of workbook.SheetNames) {
    if (normalizeUpdateHeader(sheetName) === "panduanimport") continue;
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;

    const values = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: "",
      blankrows: true,
    });
    const headerIndex = values.findIndex((row, index) => {
      if (index >= 10) return false;
      const headers = row.map((value) =>
        normalizeUpdateHeader(String(value ?? "").trim())
      );
      return (
        headers.includes("kodesku") &&
        headers.some((header) =>
          [
            "namabarang",
            "namaproduk",
            "jenisharga",
            "hargatetapid",
            "hargaminimalid",
            "hargamaksimalid",
            "deskripsilengkap",
          ].includes(header)
        )
      );
    });
    if (headerIndex < 0) continue;

    const headers = (values[headerIndex] ?? []).map((value) =>
      String(value ?? "").trim()
    );
    for (let index = headerIndex + 1; index < values.length; index++) {
      const cells = values[index] ?? [];
      const rowValues: Record<string, unknown> = {};
      headers.forEach((header, columnIndex) => {
        if (header) rowValues[header] = cells[columnIndex] ?? "";
      });
      if (
        Object.values(rowValues).some(
          (value) => String(value ?? "").trim() !== ""
        )
      ) {
        rows.push({
          sheetName,
          rowNumber: index + 1,
          values: rowValues,
        });
      }
    }
  }

  if (rows.length === 0) {
    throw new Error(
      "Tidak ditemukan baris data dengan kolom Kode SKU pada file."
    );
  }
  if (rows.length > MAX_UPDATE_ROWS) {
    throw new Error(`Jumlah data maksimal ${MAX_UPDATE_ROWS.toLocaleString("id-ID")} SKU.`);
  }
  return rows;
}

export function getSheetCategory(sheetName: string): string | null {
  return categorySheets.find(
    (category) =>
      normalizeUpdateHeader(category) === normalizeUpdateHeader(sheetName)
  ) ?? null;
}

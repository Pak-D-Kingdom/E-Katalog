import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import ExcelJS from "exceljs";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function csvCell(value: unknown): string {
    let text = String(value ?? "");

    // Mencegah formula injection ketika dibuka di Excel.
    if (/^[=+\-@\t\r]/.test(text)) {
        text = `'${text}`;
    }

    return `"${text.replace(/"/g, '""')}"`;
}

function escapeHtml(value: unknown): string {
    return String(value ?? "").replace(/[&<>"']/g, (char) => {
        const entities: Record<string, string> = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
        };

        return entities[char];
    });
}

function formatRupiah(value: unknown): string {
    if (value == null) return "-";

    return new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        maximumFractionDigits: 0,
    }).format(Number(value));
}

function buildPanduanSheet(workbook: any) {
    const ws = workbook.addWorksheet("Panduan Import", {
        views: [{ showGridLines: true }],
    });

    ws.columns = [
        { width: 12 },
        { width: 45 },
        { width: 25 },
        { width: 25 },
        { width: 25 },
        { width: 18 },
    ];

    // R1: Judul Utama
    ws.mergeCells("A1:F1");
    const r1 = ws.getCell("A1");
    r1.value = "TEMPLATE MASTER IMPORT PRODUK — DAPURKITA";
    r1.font = { bold: true, size: 16, color: { argb: "FFFFFFFF" }, name: "Arial" };
    r1.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF172B4D" } };
    r1.alignment = { horizontal: "left", vertical: "middle" };
    ws.getRow(1).height = 34;

    // R2: Subjudul
    ws.mergeCells("A2:F2");
    const r2 = ws.getCell("A2");
    r2.value = "Format baku mengikuti Form Input Produk / Kelola Produk (CRUD) website E-Katalog MBG";
    r2.font = { italic: true, size: 10, color: { argb: "FF172B4D" }, name: "Arial" };
    r2.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEAF0FC" } };
    r2.alignment = { vertical: "middle" };
    ws.getRow(2).height = 24;

    // R4: CARA PAKAI Header
    ws.mergeCells("A4:F4");
    const r4 = ws.getCell("A4");
    r4.value = "CARA PAKAI";
    r4.font = { bold: true, size: 11, color: { argb: "FFFFFFFF" }, name: "Arial" };
    r4.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFA83D00" } };
    r4.alignment = { vertical: "middle" };
    ws.getRow(4).height = 22;

    // R5-R13: Petunjuk Pemakaian
    const guides = [
        [1, "Isi data pada sheet kategori yang sesuai: Bahan Baku, Peralatan, Perizinan, atau Perawatan."],
        [2, "JANGAN mengubah nama sheet atau nama header pada baris pertama."],
        [3, "Satu baris mewakili satu produk. Baris yang seluruh kolomnya kosong akan diabaikan."],
        [4, "Kolom Kategori harus sesuai dengan nama sheet tempat data diisi."],
        [5, "Kode SKU boleh dikosongkan bila ingin dibuat otomatis oleh sistem import. Slug URL dibuat otomatis oleh website berdasarkan Nama Barang dan tidak perlu diisi di Excel."],
        [6, "Foto URL diisi dengan URL gambar yang bisa diakses oleh website. File gambar tidak ditempel langsung ke sel Excel."],
        [7, "Satuan Produk dan Deskripsi Lengkap sebaiknya diisi sesuai data produk."],
        [8, "Subkategori boleh dikosongkan. Jika diisi, gunakan nama subkategori pada kategori yang sama."],
        [9, "Simpan file dalam format .xlsx sebelum melakukan import."],
    ];

    guides.forEach(([num, text], idx) => {
        const rowNum = 5 + idx;
        ws.mergeCells(`B${rowNum}:F${rowNum}`);
        const row = ws.getRow(rowNum);
        row.height = idx === 4 ? 45 : idx === 5 ? 40 : 26;

        const cellA = row.getCell(1);
        cellA.value = num;
        cellA.font = { bold: true, size: 11, color: { argb: "FF172B4D" }, name: "Arial" };
        cellA.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEEF3FF" } };
        cellA.alignment = { horizontal: "center", vertical: "middle" };

        const cellB = row.getCell(2);
        cellB.value = text;
        cellB.font = { size: 10, color: { argb: "FF172B4D" }, name: "Arial" };
        cellB.alignment = { vertical: "middle", wrapText: true };
    });

    // R16: Aturan Pengisian Harga Header
    ws.mergeCells("A16:F16");
    const r16 = ws.getCell("A16");
    r16.value = "ATURAN PENGISIAN HARGA";
    r16.font = { bold: true, size: 11, color: { argb: "FFFFFFFF" }, name: "Arial" };
    r16.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFA83D00" } };
    r16.alignment = { vertical: "middle" };
    ws.getRow(16).height = 22;

    // R17: Header table aturan harga
    ws.mergeCells("C17:F17");
    const r17 = ws.getRow(17);
    r17.height = 26;
    [
        [1, "Jenis Harga"],
        [2, "Kolom yang Diisi"],
        [3, "Kolom yang Dikosongkan"],
    ].forEach(([col, val]) => {
        const cell = r17.getCell(col as number);
        cell.value = val;
        cell.font = { bold: true, size: 10, color: { argb: "FF172B4D" }, name: "Arial" };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEEF3FF" } };
        cell.alignment = { vertical: "middle", wrapText: true };
    });

    // R18: Tetap
    ws.mergeCells("C18:F18");
    const r18 = ws.getRow(18);
    r18.height = 28;
    r18.getCell(1).value = "tetap";
    r18.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEAF7EF" } };
    r18.getCell(1).font = { bold: true, size: 10, color: { argb: "FF21804A" }, name: "Arial" };
    r18.getCell(2).value = "Harga Tetap (IDR)";
    r18.getCell(3).value = "Harga Minimal dan Harga Maksimal";
    [1, 2, 3].forEach((c) => {
        r18.getCell(c).alignment = { vertical: "middle", wrapText: true };
    });

    // R19: Rentang
    ws.mergeCells("C19:F19");
    const r19 = ws.getRow(19);
    r19.height = 28;
    r19.getCell(1).value = "rentang";
    r19.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEAF0FC" } };
    r19.getCell(1).font = { bold: true, size: 10, color: { argb: "FF172B4D" }, name: "Arial" };
    r19.getCell(2).value = "Harga Minimal (IDR) dan Harga Maksimal (IDR)";
    r19.getCell(3).value = "Harga Tetap (IDR)";
    [1, 2, 3].forEach((c) => {
        r19.getCell(c).alignment = { vertical: "middle", wrapText: true };
    });

    // R21: CONTOH PENGISIAN Header
    ws.mergeCells("A21:F21");
    const r21 = ws.getCell("A21");
    r21.value = "CONTOH PENGISIAN (HANYA CONTOH — JANGAN SALIN SEBAGAI DATA PRODUK)";
    r21.font = { bold: true, size: 11, color: { argb: "FFFFFFFF" }, name: "Arial" };
    r21.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFA83D00" } };
    r21.alignment = { vertical: "middle" };
    ws.getRow(21).height = 24;

    // R22: Header Contoh
    const r22 = ws.getRow(22);
    r22.height = 28;
    ["Nama Barang", "Jenis Harga", "Harga Tetap (IDR)", "Harga Minimal (IDR)", "Harga Maksimal (IDR)", "Satuan Produk"].forEach((sh, idx) => {
        const c = r22.getCell(idx + 1);
        c.value = sh;
        c.font = { bold: true, size: 9, color: { argb: "FF172B4D" }, name: "Arial" };
        c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEEF3FF" } };
        c.alignment = { vertical: "middle", wrapText: true };
    });

    // R23: Sample 1
    const r23 = ws.getRow(23);
    r23.height = 24;
    r23.values = [, "Kompor Gas Komersial", "tetap", 280000, null, null, "unit"];
    r23.getCell(3).numFmt = '"Rp " #,##0';

    // R24: Sample 2
    const r24 = ws.getRow(24);
    r24.height = 24;
    r24.values = [, "Instalasi Dapur", "rentang", null, 1000000, 1500000, "paket"];
    r24.getCell(4).numFmt = '"Rp " #,##0';
    r24.getCell(5).numFmt = '"Rp " #,##0';

    // R26: Catatan
    ws.mergeCells("A26:F26");
    const r26 = ws.getCell("A26");
    r26.value = "PENTING: Template mengikuti struktur CRUD website. Slug URL dibuat otomatis oleh website berdasarkan Nama Barang. Kolom ketersediaan tidak diperlukan; produk hasil import dapat diatur aktif melalui CRUD. Endpoint import perlu membaca header template terbaru, termasuk jenis harga tetap/rentang, satuan, deskripsi, SKU, dan foto.";
    r26.font = { bold: true, size: 9, color: { argb: "FF9A3412" }, name: "Arial" };
    r26.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF4E5" } };
    r26.alignment = { vertical: "middle", wrapText: true };
    ws.getRow(26).height = 38;
}

export async function GET(request: Request) {
    try {
        await requireAdmin();

        const url = new URL(request.url);
        const format = url.searchParams.get("format") || "csv";
        const kategoriParam = url.searchParams.get("kategoriId");

        // Validasi format ekspor.
        if (!["csv", "xlsx", "pdf"].includes(format)) {
            return NextResponse.json(
                { error: "Format export tidak valid." },
                { status: 400 }
            );
        }

        // Validasi kategori.
        let selectedCategory: {
            id: number;
            nama_kategori: string;
        } | null = null;

        if (kategoriParam && kategoriParam !== "all") {
            const kategoriId = Number(kategoriParam);

            if (!Number.isInteger(kategoriId) || kategoriId < 1) {
                return NextResponse.json(
                    { error: "Kategori tidak valid." },
                    { status: 400 }
                );
            }

            selectedCategory = await prisma.kategori.findUnique({
                where: { id: kategoriId },
                select: {
                    id: true,
                    nama_kategori: true,
                },
            });

            if (!selectedCategory) {
                return NextResponse.json(
                    { error: "Kategori tidak ditemukan." },
                    { status: 404 }
                );
            }
        }

        // Mengambil produk sesuai kategori yang dipilih.
        const products = await prisma.produk.findMany({
            where: selectedCategory
                ? { kategori_id: selectedCategory.id }
                : undefined,

            orderBy: [
                { kategori: { nama_kategori: "asc" } },
                { kode_produk: "asc" },
            ],

            include: {
                kategori: {
                    select: {
                        nama_kategori: true,
                    },
                },
                subkategori: {
                    select: {
                        nama_subkategori: true,
                    },
                },
            },
        });

        const today = new Date().toISOString().slice(0, 10);

        const categoryName =
            selectedCategory?.nama_kategori ?? "Semua Kategori";

        const headers = [
            "Nama Barang",
            "Kode SKU",
            "Kategori",
            "Subkategori",
            "Jenis Harga",
            "Harga Tetap (IDR)",
            "Harga Minimal (IDR)",
            "Harga Maksimal (IDR)",
            "Satuan Produk",
            "Deskripsi Lengkap",
            "Foto URL",
        ];

        const rows = products.map((product) => [
            product.nama_produk,
            product.kode_produk,
            product.kategori?.nama_kategori ?? "",
            product.subkategori?.nama_subkategori ?? "",
            product.jenis_harga,
            product.harga == null ? "" : Number(product.harga),
            product.harga_min == null ? "" : Number(product.harga_min),
            product.harga_max == null ? "" : Number(product.harga_max),
            product.satuan,
            product.deskripsi,
            product.foto_url ?? "",
        ]);

        // ==========================================
        // 1. EXPORT CSV
        // ==========================================
        if (format === "csv") {
            const csv = [
                headers.map(csvCell).join(","),
                ...rows.map((row) => row.map(csvCell).join(",")),
            ].join("\r\n");

            return new NextResponse("\uFEFF" + csv, {
                headers: {
                    "Content-Type": "text/csv; charset=utf-8",
                    "Content-Disposition":
                        `attachment; filename="katalog-produk-${today}.csv"`,
                    "Cache-Control": "no-store",
                },
            });
        }

        // ==========================================
        // 2. EXPORT EXCEL (.XLSX)
        // ==========================================
        if (format === "xlsx") {
            const workbook = new ExcelJS.Workbook();

            workbook.creator = "DapurKita";
            workbook.subject = "Data Katalog Produk";
            workbook.title = "KATALOG PRODUK CV Beli Indonesia";
            workbook.created = new Date();

            // 1. Sheet Panduan Import
            buildPanduanSheet(workbook);

            // Normalisasi nama kategori agar alias (Bahan Baku & Food Supplies,
            // Perawatan & Maintenance, Perizinan & Legalitas, Peralatan Dapur)
            // digabung ke kategori utama saat export.
            const canonicalCategoryName = (name: string | null | undefined): string => {
                const normalized = String(name ?? "").trim().toLowerCase();
                if (normalized.includes("bahan baku")) return "Bahan Baku";
                if (normalized.includes("peralatan")) return "Peralatan";
                if (normalized.includes("perizinan")) return "Perizinan";
                if (normalized.includes("perawatan")) return "Perawatan";
                return String(name ?? "").trim();
            };

            // 2. Sheet Kategori (Peralatan, Bahan Baku, Perizinan, Perawatan)
            const standardCategories = [
                "Peralatan",
                "Bahan Baku",
                "Perizinan",
                "Perawatan",
            ];

            const categorySheetsToCreate = selectedCategory
                ? [canonicalCategoryName(selectedCategory.nama_kategori)]
                : standardCategories;

            const sheetsMap = new Map<string, any>();

            const createCategorySheet = (sheetName: string) => {
                const ws = workbook.addWorksheet(sheetName, {
                    views: [{ state: "frozen", ySplit: 1 }],
                });

                ws.columns = [
                    { width: 35 },
                    { width: 20 },
                    { width: 24 },
                    { width: 26 },
                    { width: 16 },
                    { width: 20 },
                    { width: 20 },
                    { width: 20 },
                    { width: 18 },
                    { width: 60 },
                    { width: 35 },
                ];

                const headerRow = ws.addRow(headers);
                headerRow.height = 35;
                headerRow.eachCell((cell: any) => {
                    cell.font = {
                        name: "Arial",
                        size: 10,
                        bold: true,
                        color: { argb: "FFFFFFFF" },
                    };
                    cell.fill = {
                        type: "pattern",
                        pattern: "solid",
                        fgColor: { argb: "FF172B4D" },
                    };
                    cell.alignment = {
                        horizontal: "center",
                        vertical: "middle",
                        wrapText: true,
                    };
                });

                sheetsMap.set(sheetName.toLowerCase(), ws);
                return ws;
            };

            for (const name of categorySheetsToCreate) {
                createCategorySheet(name);
            }

            // Isi baris produk ke masing-masing sheet kategori
            products.forEach((product) => {
                const catName = canonicalCategoryName(product.kategori?.nama_kategori) || "Bahan Baku";
                let ws = sheetsMap.get(catName.toLowerCase());
                if (!ws) {
                    ws = createCategorySheet(catName);
                }

                const row = ws.addRow([
                    product.nama_produk,
                    product.kode_produk,
                    catName,
                    product.subkategori?.nama_subkategori ?? "",
                    product.jenis_harga,
                    product.harga == null ? null : Number(product.harga),
                    product.harga_min == null ? null : Number(product.harga_min),
                    product.harga_max == null ? null : Number(product.harga_max),
                    product.satuan,
                    product.deskripsi,
                    product.foto_url ?? "",
                ]);

                row.eachCell((cell: any) => {
                    cell.font = {
                        name: "Arial",
                        size: 10,
                        color: { argb: "FF172B4D" },
                    };
                    cell.alignment = {
                        vertical: "top",
                        wrapText: true,
                    };
                    cell.border = {
                        bottom: {
                            style: "thin",
                            color: { argb: "FFE5EAF3" },
                        },
                    };
                });

                if (row.number % 2 === 1) {
                    row.eachCell((cell: any) => {
                        cell.fill = {
                            type: "pattern",
                            pattern: "solid",
                            fgColor: { argb: "FFF8FAFD" },
                        };
                    });
                }

                [6, 7, 8].forEach((col) => {
                    const cell = row.getCell(col);
                    cell.numFmt = '"Rp " #,##0';
                    cell.alignment = {
                        horizontal: "right",
                        vertical: "top",
                    };
                });
            });

            // Filter otomatis pada header tabel setiap sheet
            for (const ws of sheetsMap.values()) {
                ws.autoFilter = {
                    from: { row: 1, column: 1 },
                    to: { row: Math.max(1, ws.rowCount), column: headers.length },
                };
            }

            // Membuat file Excel.
            const excelBuffer = await workbook.xlsx.writeBuffer();

            return new NextResponse(new Uint8Array(excelBuffer), {
                headers: {
                    "Content-Type":
                        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    "Content-Disposition":
                        `attachment; filename="katalog-produk-${today}.xlsx"`,
                    "Cache-Control": "no-store",
                },
            });
        }

        // ==========================================
        // 3. EXPORT PDF MELALUI CETAK BROWSER
        // ==========================================

        const pdfHeaders = [
            "ID Produk",
            "Nama Barang",
            "Kode SKU",
            "Kategori",
            "Subkategori",
            "Jenis Harga",
            "Harga",
            "Satuan Produk",
            "Deskripsi Lengkap",
            "Slug URL",
            "Foto URL",
            "Status",
        ];

        const tableRows = products
            .map((product) => {
                const price =
                    product.jenis_harga === "rentang"
                        ? `${formatRupiah(product.harga_min)} - ${formatRupiah(product.harga_max)}`
                        : formatRupiah(product.harga);

                return `
          <tr>
            <td>${escapeHtml(product.id)}</td>
            <td>${escapeHtml(product.nama_produk)}</td>
            <td>${escapeHtml(product.kode_produk)}</td>
            <td>${escapeHtml(product.kategori?.nama_kategori ?? "-")}</td>
            <td>${escapeHtml(product.subkategori?.nama_subkategori ?? "-")}</td>
            <td>${escapeHtml(product.jenis_harga)}</td>
            <td>${escapeHtml(price)}</td>
            <td>${escapeHtml(product.satuan || "-")}</td>
            <td>${escapeHtml(product.deskripsi)}</td>
            <td>${escapeHtml(product.slug)}</td>
            <td>${escapeHtml(product.foto_url ?? "-")}</td>
            <td>${product.tersedia ? "Aktif" : "Nonaktif"}</td>
          </tr>
        `;
            })
            .join("");

        const html = `
      <!DOCTYPE html>
      <html lang="id">
      <head>
        <meta charset="UTF-8" />
        <title>Export Katalog DapurKita</title>

        <style>
          * {
            box-sizing: border-box;
          }

          body {
            font-family: Arial, sans-serif;
            color: #172B4D;
            padding: 24px;
          }

          h1 {
            font-size: 22px;
            margin-bottom: 6px;
          }

          .meta {
            color: #64748B;
            font-size: 11px;
            margin-bottom: 20px;
          }

          .toolbar {
            margin-bottom: 18px;
          }

          button {
            border: 0;
            border-radius: 6px;
            padding: 10px 16px;
            background: #A83D00;
            color: white;
            font-weight: bold;
            cursor: pointer;
          }

          table {
            border-collapse: collapse;
            width: 100%;
            font-size: 9px;
          }

          th, td {
            border: 1px solid #DCE4F0;
            padding: 7px;
            text-align: left;
            vertical-align: top;
            overflow-wrap: anywhere;
          }

          th {
            background: #EEF3FF;
          }

          tr {
            page-break-inside: avoid;
          }

          @page {
            size: A3 landscape;
            margin: 10mm;
          }

          @media print {
            body {
              padding: 0;
            }

            .toolbar {
              display: none;
            }
          }
        </style>
      </head>

      <body>
        <div class="toolbar">
          <button onclick="window.print()">
            Cetak / Simpan sebagai PDF
          </button>
        </div>

        <h1>Katalog Produk DapurKita</h1>

        <p class="meta">
          Kategori: ${escapeHtml(categoryName)} |
          Tanggal export: ${today} |
          Total produk: ${products.length}
        </p>

        <table>
          <thead>
            <tr>
              ${pdfHeaders.map((header) =>
            `<th>${escapeHtml(header)}</th>`
        ).join("")}
            </tr>
          </thead>

          <tbody>
            ${tableRows ||
            `<tr><td colspan="${pdfHeaders.length}">Belum ada produk.</td></tr>`
            }
          </tbody>
        </table>

        <script>
          window.addEventListener("load", () => {
            setTimeout(() => window.print(), 500);
          });
        </script>
      </body>
      </html>
    `;

        return new NextResponse(html, {
            headers: {
                "Content-Type": "text/html; charset=utf-8",
                "Cache-Control": "no-store",
            },
        });

    } catch (error) {
        if (
            error instanceof Error &&
            error.message === "UNAUTHORIZED"
        ) {
            return NextResponse.json(
                { error: "Tidak berizin." },
                { status: 401 }
            );
        }

        console.error("Export katalog error:", error);

        return NextResponse.json(
            { error: "Gagal mengekspor data katalog." },
            { status: 500 }
        );
    }
}
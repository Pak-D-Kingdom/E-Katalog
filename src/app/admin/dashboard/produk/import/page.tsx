import { FileSpreadsheet } from "lucide-react";
import ProductImportCard from "@/components/admin/dashboard/ProductImportCard";
import ProductManagementNav from "@/components/admin/ProductManagementNav";

export default function ProductImportPage() {
  return (
    <div className="min-h-screen space-y-5 bg-[#F1F5F9] p-4 sm:p-6 lg:p-8">
      <header className="rounded-2xl border border-[#DCE4F0] bg-white p-5 shadow-sm sm:p-6">
        <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#C2410C]">
          <FileSpreadsheet size={15} /> Manajemen Data Produk
        </p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#172B4D] sm:text-3xl">Import Data Produk</h1>
        <p className="mt-1 text-sm text-[#64748B]">Tambahkan produk baru atau perbarui data produk secara massal melalui file Excel atau CSV.</p>
      </header>

      <ProductManagementNav active="import" />

      <div className="space-y-4">
        <ProductImportCard
          mode="baru"
          title="Import Data Produk Baru"
          description="Menambahkan produk baru berdasarkan SKU. Produk yang sudah terdaftar akan dilewati dan tidak diubah."
        />
        <ProductImportCard
          mode="update"
          title="Import Update Data"
          description="Memperbarui data produk dari kolom selain Nama Barang dan Kode SKU. Produk dicocokkan berdasarkan SKU; nama dan SKU tidak diubah, dan SKU yang tidak ditemukan akan dilewati."
        />
      </div>
    </div>
  );
}

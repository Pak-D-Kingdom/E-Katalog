import ProductImportCard from "@/components/admin/dashboard/ProductImportCard";
import ProductManagementNav from "@/components/admin/ProductManagementNav";

export default function ProductImportPage() {
  return (
    <div className="min-h-screen space-y-5 bg-admin-neutral p-4 sm:p-6 lg:p-8">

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

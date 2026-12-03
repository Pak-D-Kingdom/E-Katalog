import ProductImportWizard from "@/components/admin/dashboard/ProductImportWizard";
import ProductManagementNav from "@/components/admin/ProductManagementNav";

export default function ProductImportPage() {
  return (
    <div className="min-h-screen space-y-5 bg-admin-neutral p-4 sm:p-6 lg:p-8">
      <ProductManagementNav active="import" />
      <div id="import-produk-baru">
        <ProductImportWizard />
      </div>
    </div>
  );
}

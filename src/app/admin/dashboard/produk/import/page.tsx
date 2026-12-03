import ProductImportWizard from "@/components/admin/dashboard/ProductImportWizard";
import ProductUpdateWizard from "@/components/admin/dashboard/ProductUpdateWizard";
import ProductManagementNav from "@/components/admin/ProductManagementNav";

export default async function ProductImportPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string | string[] }>;
}) {
  const { mode } = await searchParams;
  const updateMode = mode === "update";

  return (
    <div className="min-h-screen space-y-5 bg-admin-neutral p-4 sm:p-6 lg:p-8">
      <ProductManagementNav active={updateMode ? "update" : "import"} />

      {updateMode ? (
        <ProductUpdateWizard />
      ) : (
        <div id="import-produk-baru">
          <ProductImportWizard />
        </div>
      )}
    </div>
  );
}

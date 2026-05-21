import { Package } from "lucide-react";
import {
  CatalogProductCard as SharedCatalogProductCard,
  type CatalogViewMode,
} from "@mediloop/catalog-ui";
import { Button } from "@/components/ui/button";
import type { PharmacyMedicationCatalogItem } from "@/services/pharmacyMedicationCatalogApi";
import { mapMedicationCatalogItemToPresentation } from "@/lib/pharmacy/medicationCatalogPresentationAdapter";

type MedicationCatalogBrowseCardProps = {
  item: PharmacyMedicationCatalogItem;
  viewMode: CatalogViewMode;
  canAddToStock: boolean;
  onOpenDetail: () => void;
  onAddToStock: (event: React.MouseEvent) => void;
};

function MedicationPlaceholderImage({
  className,
}: {
  className?: string;
}) {
  return (
    <div className={`flex items-center justify-center bg-gradient-to-br from-teal-100 to-cyan-100 ${className ?? ""}`}>
      <Package className="h-10 w-10 text-teal-600/70" />
    </div>
  );
}

export function MedicationCatalogBrowseCard({
  item,
  viewMode,
  canAddToStock,
  onOpenDetail,
  onAddToStock,
}: MedicationCatalogBrowseCardProps) {
  const presentation = mapMedicationCatalogItemToPresentation(item);

  return (
    <SharedCatalogProductCard
      item={presentation}
      viewMode={viewMode}
      onClick={onOpenDetail}
      renderImage={({ className }) => <MedicationPlaceholderImage className={className} />}
      primaryAction={
        canAddToStock ? (
          <Button
            size={viewMode === "grid" ? "sm" : "default"}
            className="bg-gradient-to-r from-teal-600 to-cyan-600 text-white hover:from-teal-700 hover:to-cyan-700"
            onClick={onAddToStock}
          >
            {viewMode === "grid" ? "Add to stock" : "Add to pharmacy stock"}
          </Button>
        ) : undefined
      }
    />
  );
}

import { Boxes } from "lucide-react";
import {
  CatalogProductCard as SharedCatalogProductCard,
  type CatalogViewMode,
} from "@mediloop/catalog-ui";
import { Button } from "@/components/ui/button";
import type { ApiPharmacyStockListItem } from "@/services/pharmacyInventoryApi";
import { mapInventoryItemToPresentation } from "@/lib/pharmacy/inventoryPresentationAdapter";

type InventoryBrowseCardProps = {
  item: ApiPharmacyStockListItem;
  viewMode: CatalogViewMode;
  onOpenDetail: () => void;
  onLinkCatalog?: (event: React.MouseEvent) => void;
};

function InventoryPlaceholderImage({ className }: { className?: string }) {
  return (
    <div
      className={`flex items-center justify-center bg-gradient-to-br from-teal-100 to-cyan-100 ${className ?? ""}`}
    >
      <Boxes className="h-10 w-10 text-teal-600/70" />
    </div>
  );
}

function supplierHint(item: ApiPharmacyStockListItem): string | null {
  if (item.hasPendingSupplierOrder) {
    return item.expectedRestockDate
      ? `Supplier order in progress · ETA ${item.expectedRestockDate}`
      : "Supplier order in progress";
  }
  if (item.availabilityStatus === "under_order") return "Marked under order";
  return null;
}

export function InventoryBrowseCard({
  item,
  viewMode,
  onOpenDetail,
  onLinkCatalog,
}: InventoryBrowseCardProps) {
  const presentation = mapInventoryItemToPresentation(item);
  const supplierNotice = supplierHint(item);

  return (
    <SharedCatalogProductCard
      item={presentation}
      viewMode={viewMode}
      onClick={onOpenDetail}
      renderImage={({ className }) => <InventoryPlaceholderImage className={className} />}
      footerNotice={
        supplierNotice ? (
          <p className="text-xs text-muted-foreground">{supplierNotice}</p>
        ) : undefined
      }
      secondaryAction={
        !item.medicationCatalogId && onLinkCatalog ? (
          <Button
            size={viewMode === "grid" ? "sm" : "default"}
            variant="outline"
            onClick={onLinkCatalog}
          >
            Link databank
          </Button>
        ) : undefined
      }
      primaryAction={
        <Button
          size={viewMode === "grid" ? "sm" : "default"}
          variant="outline"
          className="border-teal-300 text-teal-800 hover:bg-teal-50"
          onClick={(event) => {
            event.stopPropagation();
            onOpenDetail();
          }}
        >
          View stock
        </Button>
      }
    />
  );
}

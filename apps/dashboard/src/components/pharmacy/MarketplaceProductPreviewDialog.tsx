import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Store } from "lucide-react";
import type { ApiPharmacyMarketplaceProduct } from "@/services/pharmacyMarketplaceProductsApi";

type MarketplaceProductPreviewDialogProps = {
  item: ApiPharmacyMarketplaceProduct | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function MarketplaceProductPreviewDialog({
  item,
  open,
  onOpenChange,
}: MarketplaceProductPreviewDialogProps) {
  if (!item) return null;

  const price =
    item.publicPrice != null
      ? `€${item.publicPrice}`
      : item.salePrice != null
        ? `€${item.salePrice.toFixed(2)}`
        : "Price on request";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Public listing preview</DialogTitle>
          <DialogDescription>
            Draft preview only — full publication pipeline is not enabled yet.
          </DialogDescription>
        </DialogHeader>
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="flex h-40 items-center justify-center bg-gradient-to-br from-violet-100 to-fuchsia-100">
            <Store className="h-14 w-14 text-violet-500/60" />
          </div>
          <div className="space-y-3 p-4">
            <div className="flex flex-wrap gap-2">
              {item.isPubliclyVisible ? (
                <Badge className="bg-emerald-600">Visible</Badge>
              ) : (
                <Badge variant="secondary">Hidden</Badge>
              )}
              {item.regulatoryType ? (
                <Badge variant="outline">{item.regulatoryType.replace(/_/g, " ")}</Badge>
              ) : null}
              {item.categoryLabel ? (
                <Badge variant="outline">{item.categoryLabel}</Badge>
              ) : null}
            </div>
            <h3 className="text-lg font-semibold">{item.publicTitle}</h3>
            {item.publicSubtitle ? (
              <p className="text-sm text-muted-foreground">{item.publicSubtitle}</p>
            ) : null}
            <p className="text-lg font-medium text-violet-700">{price}</p>
            {item.publicDescription ? (
              <p className="text-sm text-gray-600">{item.publicDescription}</p>
            ) : (
              <p className="text-sm italic text-muted-foreground">No description yet.</p>
            )}
            <p className="text-xs text-muted-foreground">
              Stock: {item.quantityAvailable} units
              {item.isLowStock ? " · low stock" : ""}
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  upsertPharmacyMarketplaceListing,
  type ApiPharmacyMarketplaceProduct,
  type MarketplaceRegulationType,
} from "@/services/pharmacyMarketplaceProductsApi";

const REGULATION_OPTIONS: MarketplaceRegulationType[] = [
  "otc",
  "parapharmacy",
  "wellness",
  "medical_device",
  "wearable",
  "cosmetic",
  "fitness",
  "supplement",
  "other",
];

type MarketplaceProductEditDialogProps = {
  item: ApiPharmacyMarketplaceProduct | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function MarketplaceProductEditDialog({
  item,
  open,
  onOpenChange,
}: MarketplaceProductEditDialogProps) {
  const queryClient = useQueryClient();
  const [publicTitle, setPublicTitle] = React.useState("");
  const [publicSubtitle, setPublicSubtitle] = React.useState("");
  const [publicDescription, setPublicDescription] = React.useState("");
  const [publicPrice, setPublicPrice] = React.useState("");
  const [categoryLabel, setCategoryLabel] = React.useState("");
  const [regulatoryType, setRegulatoryType] =
    React.useState<MarketplaceRegulationType>("parapharmacy");
  const [isPubliclyVisible, setIsPubliclyVisible] = React.useState(false);

  React.useEffect(() => {
    if (!item) return;
    setPublicTitle(item.publicTitle || item.medicationName);
    setPublicSubtitle(item.publicSubtitle ?? "");
    setPublicDescription(item.publicDescription ?? "");
    setPublicPrice(item.publicPrice ?? "");
    setCategoryLabel(item.categoryLabel ?? "");
    setRegulatoryType(item.regulatoryType ?? "parapharmacy");
    setIsPubliclyVisible(item.isPubliclyVisible);
  }, [item]);

  const mutation = useMutation({
    mutationFn: () =>
      upsertPharmacyMarketplaceListing(item!.stockItemId, {
        publicTitle: publicTitle.trim(),
        publicSubtitle: publicSubtitle.trim() || null,
        publicDescription: publicDescription.trim() || null,
        publicPrice: publicPrice.trim() || null,
        categoryLabel: categoryLabel.trim() || null,
        regulatoryType,
        isPubliclyVisible,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pharmacy-marketplace-products"] });
      queryClient.invalidateQueries({
        queryKey: ["pharmacy-marketplace-product", item?.stockItemId],
      });
      onOpenChange(false);
    },
  });

  if (!item) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit public listing</DialogTitle>
          <DialogDescription>
            Configure how this stock item may appear on the public marketplace later.
            Inventory linkage stays private.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="mp-title">Public title</Label>
            <Input
              id="mp-title"
              value={publicTitle}
              onChange={(e) => setPublicTitle(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="mp-subtitle">Subtitle</Label>
            <Input
              id="mp-subtitle"
              value={publicSubtitle}
              onChange={(e) => setPublicSubtitle(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="mp-desc">Description</Label>
            <Textarea
              id="mp-desc"
              rows={3}
              value={publicDescription}
              onChange={(e) => setPublicDescription(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="mp-price">Public price (€)</Label>
              <Input
                id="mp-price"
                inputMode="decimal"
                value={publicPrice}
                onChange={(e) => setPublicPrice(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Regulation type</Label>
              <Select
                value={regulatoryType}
                onValueChange={(v) =>
                  setRegulatoryType(v as MarketplaceRegulationType)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {REGULATION_OPTIONS.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t.replace(/_/g, " ")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="mp-category">Category label</Label>
            <Input
              id="mp-category"
              value={categoryLabel}
              onChange={(e) => setCategoryLabel(e.target.value)}
            />
          </div>
          <div className="flex items-center justify-between">
            <Label htmlFor="mp-visible">Publicly visible</Label>
            <Switch
              id="mp-visible"
              checked={isPubliclyVisible}
              onCheckedChange={setIsPubliclyVisible}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => mutation.mutate()}
            disabled={mutation.isPending || !publicTitle.trim()}
          >
            {mutation.isPending ? "Saving…" : "Save listing"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

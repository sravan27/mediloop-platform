/**
 * Add medication databank row to private pharmacy stock.
 */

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
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { PharmacyMedicationCatalogItem } from "@/services/pharmacyMedicationCatalogApi";
import {
  createPharmacyStockFromMedicationCatalog,
  type CreateStockFromCatalogParams,
} from "@/services/pharmacyInventoryApi";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";
import { invalidatePharmacyStockQueries } from "@/lib/pharmacy/pharmacyStockQueries";

function CatalogRegulatoryBadges({ row }: { row: PharmacyMedicationCatalogItem }) {
  return (
    <div className="flex flex-wrap gap-1">
      {row.prescriptionRequired && (
        <Badge variant="secondary">Prescription required</Badge>
      )}
      {row.securedPrescriptionRequired && (
        <Badge variant="destructive">Secured prescription</Badge>
      )}
      {row.controlledSubstanceFlag && (
        <Badge className="bg-amber-800 hover:bg-amber-800">Controlled</Badge>
      )}
    </div>
  );
}

export interface AddToPharmacyStockModalProps {
  item: PharmacyMedicationCatalogItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

function isExpiredDate(iso: string): boolean {
  if (!iso) return false;
  const today = new Date().toISOString().slice(0, 10);
  return iso < today;
}

export function AddToPharmacyStockModal({
  item,
  open,
  onOpenChange,
  onSuccess,
}: AddToPharmacyStockModalProps) {
  const queryClient = useQueryClient();
  const [quantityAvailable, setQuantityAvailable] = React.useState("1");
  const [reorderThreshold, setReorderThreshold] = React.useState("5");
  const [batchNumber, setBatchNumber] = React.useState("");
  const [expiryDate, setExpiryDate] = React.useState("");
  const [supplierReference, setSupplierReference] = React.useState("");
  const [locationCode, setLocationCode] = React.useState("");
  const [salePrice, setSalePrice] = React.useState("");
  const [confirmExpired, setConfirmExpired] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setQuantityAvailable("1");
    setReorderThreshold("5");
    setBatchNumber("");
    setExpiryDate("");
    setSupplierReference("");
    setLocationCode("");
    setSalePrice("");
    setConfirmExpired(false);
    setFormError(null);
  }, [open, item?.medicationCatalogId]);

  const mutation = useMutation({
    mutationFn: (body: CreateStockFromCatalogParams) =>
      createPharmacyStockFromMedicationCatalog(body),
    onSuccess: async () => {
      onOpenChange(false);
      await invalidatePharmacyStockQueries(queryClient);
      onSuccess?.();
    },
  });

  if (!item) return null;

  const qty = Number.parseFloat(quantityAvailable);
  const expired = expiryDate.trim() ? isExpiredDate(expiryDate.trim()) : false;
  const needsRegulatoryAck =
    item.controlledSubstanceFlag || item.securedPrescriptionRequired;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!Number.isFinite(qty) || qty <= 0) {
      setFormError("Quantity available must be greater than zero.");
      return;
    }
    if (expired && !confirmExpired) {
      setFormError(
        "This batch is past its expiry date. Check the confirmation box to proceed.",
      );
      return;
    }

    const body: CreateStockFromCatalogParams = {
      medicationCatalogId: item.medicationCatalogId,
      quantityAvailable: qty,
      reorderThreshold: Number.parseFloat(reorderThreshold) || 5,
      batchNumber: batchNumber.trim() || null,
      expiryDate: expiryDate.trim() || null,
      supplierReference: supplierReference.trim() || null,
      locationCode: locationCode.trim() || null,
      allowExpiredBatch: expired ? true : undefined,
    };
    const sp = salePrice.trim();
    if (sp) {
      const parsed = Number.parseFloat(sp);
      if (!Number.isFinite(parsed) || parsed < 0) {
        setFormError("Sale price must be a non-negative number.");
        return;
      }
      body.salePrice = parsed;
    }

    mutation.mutate(body, {
      onError: (err) => {
        if (err instanceof PrescriptionsApiError) {
          if (err.code === "expired_batch_not_allowed") {
            setFormError(err.message);
            return;
          }
          setFormError(err.message);
          return;
        }
        setFormError(err instanceof Error ? err.message : "Could not add stock.");
      },
    });
  };

  const apiError =
    mutation.error instanceof PrescriptionsApiError
      ? mutation.error.message
      : mutation.error instanceof Error
      ? mutation.error.message
      : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add to pharmacy stock</DialogTitle>
          <DialogDescription>
            This adds the medication to your private pharmacy stock. It will not
            appear in the public marketplace.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-md border p-3 space-y-2 text-sm">
          <p className="font-medium">{item.normalizedDisplayName}</p>
          <p className="font-mono text-xs text-muted-foreground">
            {item.codeSystem}:{item.code}
            {item.sourceSystem ? ` · ${item.sourceSystem}` : ""}
          </p>
          <CatalogRegulatoryBadges row={item} />
          {needsRegulatoryAck && (
            <Alert variant="destructive" className="mt-2">
              <AlertDescription>
                Regulated medicine — private pharmacy stock only. Never list on
                the public marketplace.
              </AlertDescription>
            </Alert>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="qty-available">Quantity available *</Label>
              <Input
                id="qty-available"
                type="number"
                min={0.01}
                step="any"
                required
                value={quantityAvailable}
                onChange={(e) => setQuantityAvailable(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="reorder-threshold">Reorder threshold</Label>
              <Input
                id="reorder-threshold"
                type="number"
                min={0}
                step="any"
                value={reorderThreshold}
                onChange={(e) => setReorderThreshold(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="batch-number">Batch number</Label>
              <Input
                id="batch-number"
                value={batchNumber}
                onChange={(e) => setBatchNumber(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="expiry-date">Expiry date</Label>
              <Input
                id="expiry-date"
                type="date"
                value={expiryDate}
                onChange={(e) => {
                  setExpiryDate(e.target.value);
                  setConfirmExpired(false);
                }}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="supplier-ref">Supplier reference</Label>
              <Input
                id="supplier-ref"
                value={supplierReference}
                onChange={(e) => setSupplierReference(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="location">Location</Label>
              <Input
                id="location"
                value={locationCode}
                onChange={(e) => setLocationCode(e.target.value)}
                placeholder="Shelf / zone code"
              />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="sale-price">Sale price (optional)</Label>
              <Input
                id="sale-price"
                type="number"
                min={0}
                step="0.01"
                value={salePrice}
                onChange={(e) => setSalePrice(e.target.value)}
                placeholder="Pharmacy fulfilment pricing only"
              />
            </div>
          </div>

          {expired && (
            <div className="flex items-start gap-2">
              <input
                id="confirm-expired"
                type="checkbox"
                className="mt-1"
                checked={confirmExpired}
                onChange={(e) => setConfirmExpired(e.target.checked)}
              />
              <Label htmlFor="confirm-expired" className="font-normal leading-snug">
                I confirm loading an expired batch into private stock for
                disposal or traceability.
              </Label>
            </div>
          )}

          {(formError || apiError) && (
            <Alert variant="destructive">
              <AlertDescription>{formError ?? apiError}</AlertDescription>
            </Alert>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? "Adding…" : "Add to stock"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

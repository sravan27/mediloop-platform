/**
 * Link an existing stock row to the medication databank (metadata only).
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
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  linkPharmacyStockToMedicationCatalog,
  type ApiPharmacyStockListItem,
} from "@/services/pharmacyInventoryApi";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";
import { invalidatePharmacyStockQueries } from "@/lib/pharmacy/pharmacyStockQueries";

export interface LinkStockToMedicationCatalogDialogProps {
  stockItem: ApiPharmacyStockListItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

export function LinkStockToMedicationCatalogDialog({
  stockItem,
  open,
  onOpenChange,
  onSuccess,
}: LinkStockToMedicationCatalogDialogProps) {
  const queryClient = useQueryClient();
  const [code, setCode] = React.useState("");
  const [codeSystem, setCodeSystem] = React.useState("CIP13");
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open || !stockItem) return;
    setCode(stockItem.medicationCode);
    setCodeSystem(stockItem.medicationCodeSystem);
    setError(null);
  }, [open, stockItem]);

  const mutation = useMutation({
    mutationFn: () => {
      if (!stockItem) throw new Error("No stock item");
      return linkPharmacyStockToMedicationCatalog(stockItem.id, {
        code: code.trim(),
        codeSystem: codeSystem.trim(),
      });
    },
    onSuccess: async () => {
      onOpenChange(false);
      await invalidatePharmacyStockQueries(queryClient);
      onSuccess?.();
    },
    onError: (err) => {
      if (err instanceof PrescriptionsApiError) {
        setError(err.message);
        return;
      }
      setError(err instanceof Error ? err.message : "Link failed.");
    },
  });

  if (!stockItem) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Link to medication databank</DialogTitle>
          <DialogDescription>
            Updates catalog metadata for {stockItem.medicationName}. Quantities
            are unchanged. For a better match, search the databank and use
            &quot;Add to pharmacy stock&quot; for new batches.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <div className="space-y-2">
            <Label htmlFor="link-code">Medication code</Label>
            <Input
              id="link-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="link-code-system">Code system</Label>
            <Input
              id="link-code-system"
              value={codeSystem}
              onChange={(e) => setCodeSystem(e.target.value)}
            />
          </div>
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={mutation.isPending || !code.trim() || !codeSystem.trim()}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending ? "Linking…" : "Link"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Edit a draft prescription line item (quantity, unit, instructions, structured dosage).
 */

import * as React from "react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StructuredDosageFields } from "@/components/prescriptions/StructuredDosageFields";
import type { ApiPrescriptionItem } from "@/services/prescriptionsApi";
import type { UpdatePrescriptionItemBody } from "@/services/prescriptionsApi";
import {
  buildStructuredDosageDraft,
  formatDosageSummaryDisplay,
  structuredDosageToFormValues,
} from "@/lib/prescriptions/structuredDosage";

type Props = {
  open: boolean;
  item: ApiPrescriptionItem | null;
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (body: UpdatePrescriptionItemBody) => Promise<void>;
};

export function EditPrescriptionItemDialog({
  open,
  item,
  submitting,
  onClose,
  onSubmit,
}: Props) {
  const [quantity, setQuantity] = React.useState("");
  const [unit, setUnit] = React.useState("tablet");
  const [legacyInstructions, setLegacyInstructions] = React.useState("");
  const [structured, setStructured] = React.useState(
    structuredDosageToFormValues({}),
  );

  React.useEffect(() => {
    if (!item || !open) return;
    setQuantity(String(item.prescribedQuantity ?? ""));
    setUnit(item.unit ?? "tablet");
    setLegacyInstructions(item.instructions ?? "");
    setStructured(structuredDosageToFormValues(item));
  }, [item, open]);

  const previewItem = item
    ? {
        ...item,
        prescribedQuantity: Number(quantity) || item.prescribedQuantity,
        unit,
        instructions: legacyInstructions || null,
        structuredDosage: buildStructuredDosageDraft(structured),
      }
    : null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!item) return;
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) return;

    const structuredDosage = buildStructuredDosageDraft(structured);
    await onSubmit({
      prescribedQuantity: qty,
      unit: unit.trim(),
      instructions: legacyInstructions.trim() || null,
      structuredDosage,
    });
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto" data-testid="edit-item-dialog">
        <DialogHeader>
          <DialogTitle>Edit medication</DialogTitle>
          <DialogDescription>
            {item?.medicationName ?? "—"} — only draft prescriptions can be edited.
          </DialogDescription>
        </DialogHeader>

        {item ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="rounded-md border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
              <span className="font-medium text-foreground">Posology preview: </span>
              {previewItem ? formatDosageSummaryDisplay(previewItem) : "—"}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="edit-qty">Quantity</Label>
                <Input
                  id="edit-qty"
                  type="number"
                  min={0}
                  step="any"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-unit">Unit</Label>
                <Select value={unit} onValueChange={setUnit}>
                  <SelectTrigger id="edit-unit">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="tablet">Tablet(s)</SelectItem>
                    <SelectItem value="capsule">Capsule(s)</SelectItem>
                    <SelectItem value="ml">ml</SelectItem>
                    <SelectItem value="box">Box(es)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <StructuredDosageFields
              values={structured}
              onChange={setStructured}
              disabled={submitting}
            />

            <div className="space-y-1.5">
              <Label htmlFor="edit-legacy-instructions">Legacy instructions (optional)</Label>
              <Input
                id="edit-legacy-instructions"
                value={legacyInstructions}
                onChange={(e) => setLegacyInstructions(e.target.value)}
                placeholder="Additional free text if needed"
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting} data-testid="edit-item-save">
                {submitting ? "Saving…" : "Save changes"}
              </Button>
            </DialogFooter>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

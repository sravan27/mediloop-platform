/**
 * PR1 — pharmacist modal to notify patient about a shortage line.
 */

import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  ApiPreparationItemAvailability,
  ApiPharmacyShortageNotification,
  PharmacyShortageReason,
} from "@/services/pharmacyApi";
import { createPharmacyShortageNotification } from "@/services/pharmacyApi";

const REASON_LABELS: Record<PharmacyShortageReason, string> = {
  out_of_stock: "Out of stock",
  partial_stock: "Partial stock available",
  under_order: "Under order (restock pending)",
  discontinued: "Discontinued",
  unavailable: "Unavailable",
  generic_available: "Generic alternative available",
};

function defaultReason(
  item: ApiPreparationItemAvailability,
): PharmacyShortageReason {
  if (item.primaryTag === "under_order") return "under_order";
  if (item.primaryTag === "partially_available") return "partial_stock";
  if (item.tags.includes("generic_available")) return "generic_available";
  if (item.primaryTag === "discontinued_or_unavailable") return "discontinued";
  return "out_of_stock";
}

function defaultMessage(item: ApiPreparationItemAvailability): string {
  if (item.primaryTag === "under_order" && item.expectedRestockDate) {
    return `We have ordered this item and expect restock around ${item.expectedRestockDate}.`;
  }
  if (item.tags.includes("generic_available")) {
    return "A generic alternative may be available. Please let us know your preference.";
  }
  return "We cannot fully prepare this item yet. Please review your options.";
}

export function itemNeedsShortageNotify(
  item: ApiPreparationItemAvailability,
): boolean {
  if (item.primaryTag === "in_stock" || item.primaryTag === "low_stock") {
    return item.tags.includes("generic_available");
  }
  return true;
}

export function ShortageNotifyModal(props: {
  open: boolean;
  inboxId: string;
  item: ApiPreparationItemAvailability | null;
  pharmacyOrderId?: string | null;
  onClose: () => void;
  onSent: (notification: ApiPharmacyShortageNotification) => void;
}) {
  const { open, inboxId, item, pharmacyOrderId, onClose, onSent } = props;
  const [reason, setReason] = React.useState<PharmacyShortageReason>("out_of_stock");
  const [message, setMessage] = React.useState("");
  const [restockDate, setRestockDate] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!item) return;
    setReason(defaultReason(item));
    setMessage(defaultMessage(item));
    setRestockDate(item.expectedRestockDate?.slice(0, 10) ?? "");
    setError(null);
  }, [item]);

  async function handleSubmit() {
    if (!item) return;
    setSubmitting(true);
    setError(null);
    try {
      const notification = await createPharmacyShortageNotification(inboxId, {
        prescriptionItemId: item.prescriptionItemId,
        reason,
        pharmacistMessage: message.trim() || undefined,
        expectedRestockDate: restockDate.trim() || undefined,
        patientChoiceRequested: true,
        pharmacyOrderId: pharmacyOrderId ?? undefined,
      });
      onSent(notification);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not notify patient.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent data-testid="shortage-notify-modal">
        <DialogHeader>
          <DialogTitle>Notify patient</DialogTitle>
          <DialogDescription>
            Send a fulfilment update to the patient. This does not change the
            prescription — only communicates stock status and asks for a
            preference.
          </DialogDescription>
        </DialogHeader>

        {item ? (
          <div className="space-y-4">
            <p className="text-sm font-medium">{item.medicationName}</p>

            <div className="space-y-2">
              <Label htmlFor="shortage-reason">Reason</Label>
              <Select
                value={reason}
                onValueChange={(v) => setReason(v as PharmacyShortageReason)}
              >
                <SelectTrigger id="shortage-reason">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(REASON_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="shortage-message">Message to patient</Label>
              <Textarea
                id="shortage-message"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={4}
              />
            </div>

            {(reason === "under_order" || restockDate) ? (
              <div className="space-y-2">
                <Label htmlFor="shortage-restock">Expected restock date</Label>
                <Input
                  id="shortage-restock"
                  type="date"
                  value={restockDate}
                  onChange={(e) => setRestockDate(e.target.value)}
                />
              </div>
            ) : null}

            <p className="text-xs text-muted-foreground">
              The patient can choose to wait, accept a generic (if offered),
              request another pharmacy later, or decline the item.
            </p>

            {error ? (
              <p className="text-sm text-destructive" role="alert">{error}</p>
            ) : null}
          </div>
        ) : null}

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            onClick={() => void handleSubmit()}
            disabled={submitting || !item}
            data-testid="shortage-notify-submit"
          >
            {submitting ? "Sending…" : "Send notification"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

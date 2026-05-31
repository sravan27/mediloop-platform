/**
 * Inventory PR B — stock item detail drawer with movement history and
 * manual adjustment (confirmation required, note mandatory).
 */

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";

import { PharmacyStockStatusBadge } from "@/components/pharmacy/PharmacyStockStatusBadge";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import {
  adjustPharmacyStock,
  listPharmacyStockMovements,
  type ApiPharmacyStockListItem,
  type PharmacyStockAdjustKind,
} from "@/services/pharmacyInventoryApi";
import { invalidatePharmacyStockQueries } from "@/lib/pharmacy/pharmacyStockQueries";

const ADJUST_KIND_OPTIONS: { value: PharmacyStockAdjustKind; label: string }[] =
  [
    { value: "correction", label: "Stock correction (+/− available)" },
    { value: "received", label: "Received stock" },
    { value: "damaged", label: "Damaged item" },
    { value: "lost", label: "Lost item" },
    { value: "expired", label: "Expired item" },
    { value: "reservation_release", label: "Release reserved stock" },
  ];

function formatWhen(iso: string): string {
  try {
    return format(new Date(iso), "PP p");
  } catch {
    return iso;
  }
}

export function PharmacyInventoryStockDrawer({
  item,
  open,
  onOpenChange,
}: {
  item: ApiPharmacyStockListItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const stockItemId = item?.id ?? null;

  const [adjustKind, setAdjustKind] =
    React.useState<PharmacyStockAdjustKind>("correction");
  const [quantity, setQuantity] = React.useState("");
  const [quantityDelta, setQuantityDelta] = React.useState("");
  const [note, setNote] = React.useState("");
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["pharmacy", "stock", stockItemId, "movements"],
    queryFn: () => listPharmacyStockMovements(stockItemId!, { limit: 50 }),
    enabled: open && !!stockItemId,
  });

  const adjustMutation = useMutation({
    mutationFn: () => {
      const body =
        adjustKind === "correction"
          ? {
              kind: adjustKind,
              quantityDelta: Number.parseFloat(quantityDelta),
              note: note.trim(),
            }
          : {
              kind: adjustKind,
              quantity: Number.parseFloat(quantity),
              note: note.trim(),
            };
      return adjustPharmacyStock(stockItemId!, body);
    },
    onSuccess: async () => {
      setConfirmOpen(false);
      setNote("");
      setQuantity("");
      setQuantityDelta("");
      await invalidatePharmacyStockQueries(queryClient);
      void refetch();
    },
  });

  const stock = data?.stockItem;
  const movements = data?.movements ?? [];

  const parsedQty = Number.parseFloat(quantity);
  const parsedDelta = Number.parseFloat(quantityDelta);
  const usesDelta = adjustKind === "correction";

  const previewBefore = stock
    ? {
        available: stock.quantityAvailable,
        reserved: stock.quantityReserved,
      }
    : item
    ? {
        available: item.quantityAvailable,
        reserved: item.quantityReserved,
      }
    : null;

  const previewAfter = previewBefore
    ? (() => {
        if (adjustKind === "reservation_release") {
          const q = parsedQty;
          if (!Number.isFinite(q) || q <= 0) return null;
          return {
            available: previewBefore.available + q,
            reserved: previewBefore.reserved - q,
          };
        }
        const delta = usesDelta ? parsedDelta : adjustKind === "received"
          ? parsedQty
          : -parsedQty;
        if (!Number.isFinite(delta)) return null;
        const nextAvailable = previewBefore.available + delta;
        if (nextAvailable < 0) return null;
        return {
          available: nextAvailable,
          reserved: previewBefore.reserved,
        };
      })()
    : null;

  const canSubmit =
    note.trim().length >= 3 &&
    (usesDelta
      ? Number.isFinite(parsedDelta) && parsedDelta !== 0
      : Number.isFinite(parsedQty) && parsedQty > 0) &&
    previewAfter != null &&
    previewAfter.available >= 0 &&
    previewAfter.reserved >= 0;

  const openConfirm = () => {
    if (!canSubmit) return;
    setConfirmOpen(true);
  };

  if (!item) return null;

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle>{item.medicationName}</SheetTitle>
            <SheetDescription>
              {item.medicationCode}
              {item.batchNumber ? ` · Batch ${item.batchNumber}` : ""}
            </SheetDescription>
          </SheetHeader>

          <div className="mt-4 space-y-6">
            <div className="flex flex-wrap items-center gap-2">
              <PharmacyStockStatusBadge
                status={item.availabilityStatus}
                isLowStock={item.isLowStock}
              />
              <span className="text-sm text-muted-foreground">
                Available {stock?.quantityAvailable ?? item.quantityAvailable}{" "}
                · Reserved {stock?.quantityReserved ?? item.quantityReserved}
              </span>
            </div>

            <section className="space-y-3 rounded-lg border p-4">
              <h3 className="font-medium">Movement history</h3>
              {isLoading ? (
                <LoadingPanel label="Loading movements…" />
              ) : isError ? (
                <ErrorPanel error={error} onRetry={() => refetch()} />
              ) : movements.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No movements recorded for this batch yet.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>When</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead className="text-right">Δ</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {movements.map((m) => (
                      <TableRow key={m.id}>
                        <TableCell className="text-xs">
                          {formatWhen(m.createdAt)}
                        </TableCell>
                        <TableCell className="text-xs">
                          {m.movementType.replace(/_/g, " ")}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-xs">
                          {m.quantityDelta > 0 ? "+" : ""}
                          {m.quantityDelta}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </section>

            <section className="space-y-3 rounded-lg border p-4">
              <h3 className="font-medium">Adjust stock</h3>
              <p className="text-sm text-muted-foreground">
                Manual pharmacy adjustment only. A note is required; changes are
                recorded in the movement ledger.
              </p>

              <div className="space-y-2">
                <Label>Adjustment type</Label>
                <Select
                  value={adjustKind}
                  onValueChange={(v) =>
                    setAdjustKind(v as PharmacyStockAdjustKind)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ADJUST_KIND_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {usesDelta ? (
                <div className="space-y-2">
                  <Label htmlFor="qty-delta">Quantity change (signed)</Label>
                  <Input
                    id="qty-delta"
                    type="number"
                    step="any"
                    placeholder="e.g. -2 or 5"
                    value={quantityDelta}
                    onChange={(e) => setQuantityDelta(e.target.value)}
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  <Label htmlFor="qty">Quantity</Label>
                  <Input
                    id="qty"
                    type="number"
                    min={0}
                    step="any"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                  />
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="adjust-note">Reason / note</Label>
                <Textarea
                  id="adjust-note"
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Required — describe why this adjustment is made"
                />
              </div>

              {previewBefore && previewAfter ? (
                <div className="rounded-md bg-muted/50 p-3 text-sm">
                  <p className="font-medium">Preview</p>
                  <p>
                    Available: {previewBefore.available} →{" "}
                    {previewAfter.available}
                  </p>
                  <p>
                    Reserved: {previewBefore.reserved} → {previewAfter.reserved}
                  </p>
                </div>
              ) : null}

              <Button
                type="button"
                disabled={!canSubmit || adjustMutation.isPending}
                onClick={openConfirm}
              >
                Review adjustment
              </Button>

              {adjustMutation.isError ? (
                <ErrorPanel
                  error={adjustMutation.error}
                  onRetry={() => adjustMutation.reset()}
                />
              ) : null}
            </section>
          </div>
        </SheetContent>
      </Sheet>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm stock adjustment</AlertDialogTitle>
            <AlertDialogDescription>
              This will update inventory for {item.medicationName} and append an
              immutable movement record. This cannot be undone from the UI.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {previewBefore && previewAfter ? (
            <div className="space-y-1 text-sm">
              <p>
                Available: {previewBefore.available} → {previewAfter.available}
              </p>
              <p>
                Reserved: {previewBefore.reserved} → {previewAfter.reserved}
              </p>
              <p className="text-muted-foreground">Note: {note.trim()}</p>
            </div>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={adjustMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={adjustMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                adjustMutation.mutate();
              }}
            >
              {adjustMutation.isPending ? "Saving…" : "Confirm adjustment"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

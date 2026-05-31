/**
 * Frontend PR 6 — basket assembly form.
 *
 * Mounts inside the pharmacy preparation page once preparation is in
 * progress. Provides one row per prescription item with:
 *
 *   - a fulfilment kind selector (exact / generic / unavailable / deferred)
 *   - a quantity input (auto-defaults to prescribed quantity for exact /
 *     generic; locked to 0 for unavailable / deferred)
 *   - a stock-item selector for generic substitution, populated from
 *     the preparation snapshot's `genericAlternatives`
 *   - an optional patient-choice dropdown, only when the choice is
 *     valid for the current kind / quantity (matches the backend
 *     validator's per-kind rules)
 *   - an optional unavailable-reason note when kind = unavailable
 *   - an optional unit price for exact/generic (so missing_price /
 *     no_priced_lines errors can be resolved without leaving the page)
 *
 * The submit handler calls `POST assemble-order` with the full
 * snapshot — the backend rejects partial bodies with
 * `missing_prescription_items`, which the global error mapper
 * surfaces via the page-level error panel.
 *
 * The form does NOT mutate stock directly — stock changes only
 * happen on lock-for-payment, which is gated by the parent panel.
 */

import * as React from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

import type {
  ApiAssembledOrderSummary,
  ApiPreparationItemAvailability,
  AssembleOrderInput,
  AssembleOrderInputLine,
  FulfilmentKind,
  PatientChoice,
} from "@/services/pharmacyApi";

// ---------------------------------------------------------------------------
// Per-item form state
// ---------------------------------------------------------------------------

interface ItemState {
  fulfilmentKind: FulfilmentKind;
  /** As an editable string so users can clear the field without
   *  immediately falling back to 0. We coerce on submit. */
  quantity: string;
  stockItemId: string | null;
  patientChoice: PatientChoice | "none";
  unavailableReason: string;
  /** As a string for the same reason as quantity. Empty = no price. */
  unitPrice: string;
}

function defaultStateFor(item: ApiPreparationItemAvailability): ItemState {
  return {
    fulfilmentKind: "exact",
    quantity: String(item.prescribedQuantity),
    stockItemId: null,
    patientChoice: "none",
    unavailableReason: "",
    unitPrice: item.exactStock?.salePrice != null
      ? String(item.exactStock.salePrice)
      : "",
  };
}

// ---------------------------------------------------------------------------
// Validity helpers — mirror backend per-kind rules
// ---------------------------------------------------------------------------

function allowedPatientChoices(
  state: ItemState,
  item: ApiPreparationItemAvailability,
): PatientChoice[] {
  const qty = Number(state.quantity);
  const prescribed = item.prescribedQuantity;
  const isPartial = Number.isFinite(qty) && qty > 0 && qty < prescribed;
  switch (state.fulfilmentKind) {
    case "generic":
      // Generic always assumes patient accepted the substitution by
      // default; we still allow `wants_later_delivery` /
      // `transfer_remaining_to_other_pharmacy` when only part of the
      // prescribed quantity could be dispensed as generic.
      return isPartial
        ? [
          "accepted_generic",
          "wants_later_delivery",
          "transfer_remaining_to_other_pharmacy",
        ]
        : ["accepted_generic"];
    case "unavailable":
      return ["refused_generic", "wants_later_delivery"];
    case "deferred":
      return ["wants_later_delivery"];
    case "exact":
    default:
      return isPartial
        ? ["wants_later_delivery", "transfer_remaining_to_other_pharmacy"]
        : [];
  }
}

const PATIENT_CHOICE_LABELS: Record<PatientChoice, string> = {
  accepted_generic: "Patient accepted generic",
  refused_generic: "Patient refused generic",
  wants_later_delivery: "Patient prefers to wait",
  transfer_remaining_to_other_pharmacy:
    "Patient wants the rest from another pharmacy",
};

const KIND_LABELS: Record<FulfilmentKind, string> = {
  exact: "Exact medication",
  generic: "Generic substitution",
  unavailable: "Unavailable",
  deferred: "Hold for later",
};

const KIND_HELP: Record<FulfilmentKind, string> = {
  exact:
    "Dispense the medication exactly as prescribed. Enter the quantity you can supply now.",
  generic:
    "Dispense an equivalent generic from your stock. Select which product you are using.",
  unavailable:
    "You cannot supply this line at all (discontinued, not stocked, patient declined substitution).",
  deferred:
    "Use when you are not dispensing today but expect to supply later — for example a supplier order is on its way, or you will reorder soon and the patient agreed to wait. Quantity stays at zero. Choose Unavailable instead if you cannot fulfil this line at all.",
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export interface AssembleBasketFormProps {
  items: ApiPreparationItemAvailability[];
  submitting?: boolean;
  pageError?: string | null;
  /** Optional callback fired after submit with the validated payload.
   *  Throwing inside `onSubmit` keeps the form mounted so the parent
   *  can surface backend error mapping in `pageError`. */
  onSubmit: (
    input: AssembleOrderInput,
  ) => Promise<ApiAssembledOrderSummary | void> | void;
  /** Optional pre-existing draft order — if present, defaults rows to
   *  the previously-saved values so editing feels stable. */
  existingOrder?: ApiAssembledOrderSummary | null;
}

export function AssembleBasketForm(props: AssembleBasketFormProps) {
  const {
    items,
    submitting,
    pageError,
    onSubmit,
    existingOrder,
  } = props;

  const initialStates = React.useMemo(() => {
    const map = new Map<string, ItemState>();
    for (const item of items) {
      // Prefer existing order draft state if we have one.
      const existing = existingOrder?.items.find(
        (i) => i.prescriptionItemId === item.prescriptionItemId,
      );
      if (existing) {
        map.set(item.prescriptionItemId, {
          fulfilmentKind: existing.fulfilmentKind,
          quantity: String(existing.quantity),
          stockItemId: existing.stockItemId ?? null,
          patientChoice: existing.patientChoice ?? "none",
          unavailableReason: existing.unavailableReason ?? "",
          unitPrice: existing.unitPrice != null ? String(existing.unitPrice) : "",
        });
      } else {
        map.set(item.prescriptionItemId, defaultStateFor(item));
      }
    }
    return map;
    // We deliberately only resync when the items list (identity) changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, existingOrder]);

  const [states, setStates] = React.useState<Map<string, ItemState>>(
    initialStates,
  );

  // If items change (e.g. a fresh GET pulls more rows in), resync.
  React.useEffect(() => {
    setStates(initialStates);
  }, [initialStates]);

  const [localError, setLocalError] = React.useState<string | null>(null);

  function patchState(itemId: string, patch: Partial<ItemState>) {
    setStates((prev) => {
      const next = new Map(prev);
      const current = prev.get(itemId) ?? defaultStateFor(
        items.find((i) => i.prescriptionItemId === itemId)!,
      );
      const merged: ItemState = { ...current, ...patch };
      // Auto-zero quantity when kind shifts to unavailable/deferred so
      // the backend validator doesn't complain.
      if (
        patch.fulfilmentKind === "unavailable" ||
        patch.fulfilmentKind === "deferred"
      ) {
        merged.quantity = "0";
        merged.stockItemId = null;
      }
      if (patch.fulfilmentKind === "exact") {
        merged.stockItemId = null;
      }
      // If patient choice is no longer valid for the new kind, drop it.
      const item = items.find((i) => i.prescriptionItemId === itemId);
      if (item) {
        const allowed = allowedPatientChoices(merged, item);
        if (
          merged.patientChoice !== "none" &&
          !allowed.includes(merged.patientChoice as PatientChoice)
        ) {
          merged.patientChoice = "none";
        }
      }
      next.set(itemId, merged);
      return next;
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalError(null);

    const lines: AssembleOrderInputLine[] = [];
    for (const item of items) {
      const state = states.get(item.prescriptionItemId);
      if (!state) {
        setLocalError(
          "Some prescription items are missing a decision. Please reload.",
        );
        return;
      }

      const qtyNum = state.quantity === ""
        ? 0
        : Number.parseFloat(state.quantity);
      if (!Number.isFinite(qtyNum) || qtyNum < 0) {
        setLocalError(
          `Quantity for "${item.medicationName}" must be a non-negative number.`,
        );
        return;
      }
      if (
        (state.fulfilmentKind === "exact" ||
          state.fulfilmentKind === "generic") &&
        qtyNum <= 0
      ) {
        setLocalError(
          `Quantity for "${item.medicationName}" must be greater than zero for exact / generic fulfilment.`,
        );
        return;
      }
      if (qtyNum > item.prescribedQuantity) {
        setLocalError(
          `Quantity for "${item.medicationName}" cannot exceed the prescribed quantity (${item.prescribedQuantity}).`,
        );
        return;
      }
      if (
        state.fulfilmentKind === "generic" &&
        (state.stockItemId == null || state.stockItemId === "")
      ) {
        setLocalError(
          `Please pick a generic stock item for "${item.medicationName}".`,
        );
        return;
      }

      const unitPriceNum = state.unitPrice === ""
        ? null
        : Number.parseFloat(state.unitPrice);
      if (
        unitPriceNum != null &&
        (!Number.isFinite(unitPriceNum) || unitPriceNum < 0)
      ) {
        setLocalError(
          `Unit price for "${item.medicationName}" must be a non-negative number.`,
        );
        return;
      }

      const line: AssembleOrderInputLine = {
        prescriptionItemId: item.prescriptionItemId,
        fulfilmentKind: state.fulfilmentKind,
        quantity: qtyNum,
        stockItemId: state.fulfilmentKind === "generic"
          ? state.stockItemId
          : null,
        patientChoice: state.patientChoice === "none"
          ? null
          : state.patientChoice,
        unitPrice: unitPriceNum,
      };
      if (state.fulfilmentKind === "unavailable" && state.unavailableReason) {
        line.unavailableReason = state.unavailableReason.trim() || null;
      }
      lines.push(line);
    }

    await onSubmit({ items: lines });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Assemble the basket</CardTitle>
        <p className="text-sm text-muted-foreground">
          For every prescribed line, choose how you will fulfil it and save the
          basket before requesting payment. You must decide on all lines — leave
          none blank.
        </p>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={(e) => void handleSubmit(e)}
          // noValidate so JS-side guards (and not HTML5 rangeOverflow
          // tooltips) deliver the user-friendly error messages.
          noValidate
          data-testid="assemble-basket-form"
          className="space-y-6"
        >
          {items.map((item) => {
            const state = states.get(item.prescriptionItemId) ??
              defaultStateFor(item);
            const allowed = allowedPatientChoices(state, item);
            return (
              <div
                key={item.prescriptionItemId}
                className="rounded-md border p-4"
                data-testid={`assemble-line-${item.prescriptionItemId}`}
              >
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <p className="font-medium">{item.medicationName}</p>
                    <p className="text-xs font-mono text-muted-foreground">
                      {item.medicationCodeSystem}: {item.medicationCode}
                    </p>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Prescribed: {item.prescribedQuantity}
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label htmlFor={`kind-${item.prescriptionItemId}`}>
                      Fulfilment
                    </Label>
                    <Select
                      value={state.fulfilmentKind}
                      onValueChange={(v) =>
                        patchState(item.prescriptionItemId, {
                          fulfilmentKind: v as FulfilmentKind,
                        })}
                    >
                      <SelectTrigger
                        id={`kind-${item.prescriptionItemId}`}
                        data-testid={`kind-${item.prescriptionItemId}`}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="exact">
                          {KIND_LABELS.exact}
                        </SelectItem>
                        <SelectItem
                          value="generic"
                          disabled={item.genericAlternatives.length === 0}
                        >
                          {KIND_LABELS.generic}
                        </SelectItem>
                        <SelectItem value="unavailable">
                          {KIND_LABELS.unavailable}
                        </SelectItem>
                        <SelectItem value="deferred">
                          {KIND_LABELS.deferred}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">
                      {KIND_HELP[state.fulfilmentKind]}
                    </p>
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor={`qty-${item.prescriptionItemId}`}>
                      Quantity
                    </Label>
                    <Input
                      id={`qty-${item.prescriptionItemId}`}
                      type="number"
                      min={0}
                      max={item.prescribedQuantity}
                      step={1}
                      value={state.quantity}
                      onChange={(e) =>
                        patchState(item.prescriptionItemId, {
                          quantity: e.target.value,
                        })}
                      disabled={state.fulfilmentKind === "unavailable" ||
                        state.fulfilmentKind === "deferred"}
                      data-testid={`qty-${item.prescriptionItemId}`}
                    />
                  </div>

                  {state.fulfilmentKind === "exact" ||
                      state.fulfilmentKind === "generic"
                    ? (
                      <div className="space-y-1">
                        <Label htmlFor={`price-${item.prescriptionItemId}`}>
                          Unit price
                        </Label>
                        <Input
                          id={`price-${item.prescriptionItemId}`}
                          type="number"
                          min={0}
                          step="0.01"
                          value={state.unitPrice}
                          onChange={(e) =>
                            patchState(item.prescriptionItemId, {
                              unitPrice: e.target.value,
                            })}
                          data-testid={`price-${item.prescriptionItemId}`}
                        />
                        <p className="text-xs text-muted-foreground">
                          Patient charge per unit dispensed. Pre-filled from
                          stock when available.
                        </p>
                      </div>
                    )
                    : null}
                </div>

                {state.fulfilmentKind === "generic"
                  ? (
                    <div className="mt-3 space-y-1">
                      <Label htmlFor={`stock-${item.prescriptionItemId}`}>
                        Generic stock item
                      </Label>
                      {item.genericAlternatives.length === 0
                        ? (
                          <p className="text-sm text-muted-foreground">
                            No generic alternatives are available for this
                            line.
                          </p>
                        )
                        : (
                          <Select
                            value={state.stockItemId ?? undefined}
                            onValueChange={(v) =>
                              patchState(item.prescriptionItemId, {
                                stockItemId: v,
                              })}
                          >
                            <SelectTrigger
                              id={`stock-${item.prescriptionItemId}`}
                              data-testid={`stock-${item.prescriptionItemId}`}
                            >
                              <SelectValue placeholder="Pick a generic…" />
                            </SelectTrigger>
                            <SelectContent>
                              {item.genericAlternatives.map((alt) => (
                                <SelectItem
                                  key={alt.stockItemId}
                                  value={alt.stockItemId}
                                >
                                  {alt.medicationName} — on hand:{" "}
                                  {alt.quantityAvailable}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                    </div>
                  )
                  : null}

                {state.fulfilmentKind === "unavailable"
                  ? (
                    <div className="mt-3 space-y-1">
                      <Label
                        htmlFor={`reason-${item.prescriptionItemId}`}
                      >
                        Reason (optional)
                      </Label>
                      <Textarea
                        id={`reason-${item.prescriptionItemId}`}
                        value={state.unavailableReason}
                        onChange={(e) =>
                          patchState(item.prescriptionItemId, {
                            unavailableReason: e.target.value,
                          })}
                        placeholder="e.g. medication discontinued by the manufacturer"
                        rows={2}
                        data-testid={`reason-${item.prescriptionItemId}`}
                      />
                    </div>
                  )
                  : null}

                {allowed.length > 0
                  ? (
                    <div className="mt-3 space-y-1">
                      <Label htmlFor={`pchoice-${item.prescriptionItemId}`}>
                        Patient choice (optional)
                      </Label>
                      <Select
                        value={state.patientChoice}
                        onValueChange={(v) =>
                          patchState(item.prescriptionItemId, {
                            patientChoice: v as PatientChoice | "none",
                          })}
                      >
                        <SelectTrigger
                          id={`pchoice-${item.prescriptionItemId}`}
                          data-testid={`pchoice-${item.prescriptionItemId}`}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">
                            No patient interaction recorded
                          </SelectItem>
                          {allowed.map((c) => (
                            <SelectItem key={c} value={c}>
                              {PATIENT_CHOICE_LABELS[c]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )
                  : null}
              </div>
            );
          })}

          {(localError ?? pageError)
            ? (
              <div
                role="alert"
                className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
                data-testid="assemble-error"
              >
                {localError ?? pageError}
              </div>
            )
            : null}

          <div className="flex justify-end">
            <Button
              type="submit"
              disabled={submitting || items.length === 0}
              data-testid="assemble-submit"
            >
              {submitting ? "Saving basket…" : "Save basket"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

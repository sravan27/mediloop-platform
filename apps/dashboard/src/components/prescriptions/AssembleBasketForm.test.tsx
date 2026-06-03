/* @vitest-environment jsdom */
/**
 * Frontend PR 6 — tests for the basket assembly form.
 *
 *   1. defaults all rows to kind="exact" with prescribed quantity
 *   2. switching a row to "generic" reveals the stock dropdown +
 *      blocks submit until a stock item is picked
 *   3. switching a row to "unavailable" disables quantity (locked to 0)
 *   4. switching a row to "deferred" disables quantity (locked to 0)
 *   5. submit success calls onSubmit with the full snapshot for every
 *      prescription item (catching the backend `missing_prescription_items`
 *      rule locally so it never has to round-trip)
 *   6. submit failure surfaces the page-level error (pageError prop)
 *   7. patient choice dropdown shows only options allowed for the
 *      current kind / quantity combination
 */
import React from "react";
import { describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { AssembleBasketForm } from "./AssembleBasketForm";
import type { ApiPreparationItemAvailability } from "@/services/pharmacyApi";

function fakeItem(
  overrides: Partial<ApiPreparationItemAvailability> = {},
): ApiPreparationItemAvailability {
  return {
    prescriptionItemId: "it-1",
    medicationCode: "AMX-500",
    medicationCodeSystem: "atc",
    medicationName: "Amoxicillin 500 mg",
    prescribedQuantity: 14,
    primaryTag: "in_stock",
    tags: ["in_stock"],
    hasGenericAlternative: false,
    hasPendingSupplierOrder: false,
    exactStock: {
      stockItemId: "stk-exact-1",
      quantityAvailable: 100,
      reorderThreshold: 5,
      expiryDate: null,
      unitCost: 1,
      salePrice: 2.5,
      reimbursementRate: 0.65,
    },
    genericAlternatives: [],
    expectedRestockDate: null,
    ...overrides,
  };
}

describe("AssembleBasketForm", () => {
  it("defaults all rows to exact + prescribed quantity", () => {
    render(
      <AssembleBasketForm items={[fakeItem()]} onSubmit={() => {}} />,
    );
    const qty = screen.getByTestId("qty-it-1") as HTMLInputElement;
    expect(qty.value).toBe("14");
    const stockQty = screen.getByTestId("stock-qty-it-1") as HTMLInputElement;
    expect(stockQty.value).toBe("100");
    cleanup();
  });

  it("shows stock warning when quantity exceeds on-hand stock", async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    render(
      <AssembleBasketForm
        items={[
          fakeItem({
            prescribedQuantity: 14,
            exactStock: {
              stockItemId: "stk-exact-1",
              quantityAvailable: 5,
              reorderThreshold: 5,
              expiryDate: null,
              unitCost: 1,
              salePrice: 2.5,
              reimbursementRate: 0.65,
            },
          }),
        ]}
        onSubmit={onSubmit}
      />,
    );
    expect(screen.getByTestId("stock-qty-it-1")).toHaveValue("5");
    expect(screen.getByTestId("stock-warning-it-1")).toBeTruthy();
    await user.click(screen.getByTestId("assemble-submit"));
    await waitFor(() => expect(onSubmit).not.toHaveBeenCalled());
    cleanup();
  });

  it("submits the full snapshot for every prescription item", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const items = [
      fakeItem(),
      fakeItem({
        prescriptionItemId: "it-2",
        medicationName: "Ibuprofen 200 mg",
        prescribedQuantity: 30,
      }),
    ];
    const user = userEvent.setup();
    render(<AssembleBasketForm items={items} onSubmit={onSubmit} />);
    await user.click(screen.getByTestId("assemble-submit"));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const payload = onSubmit.mock.calls[0]?.[0];
    expect(payload.items).toHaveLength(2);
    const ids = payload.items.map(
      (i: { prescriptionItemId: string }) => i.prescriptionItemId,
    );
    expect(ids).toEqual(expect.arrayContaining(["it-1", "it-2"]));
    expect(payload.items[0].fulfilmentKind).toBe("exact");
    expect(payload.items[0].quantity).toBe(14);
  });

  it("blocks submission when generic is selected but no stock item picked", async () => {
    const onSubmit = vi.fn();
    const item = fakeItem({
      genericAlternatives: [
        {
          stockItemId: "stk-gen-1",
          medicationCode: "AMX-500-GEN",
          medicationCodeSystem: "atc",
          medicationName: "Amoxicillin GenA",
          activeSubstance: null,
          quantityAvailable: 50,
          unitCost: 1,
          salePrice: 1.5,
          reimbursementRate: 0.65,
        },
      ],
    });
    const user = userEvent.setup();
    render(<AssembleBasketForm items={[item]} onSubmit={onSubmit} />);

    // Switch the kind to "generic".
    await user.click(screen.getByTestId("kind-it-1"));
    await user.click(screen.getByRole("option", { name: /generic/i }));

    await user.click(screen.getByTestId("assemble-submit"));
    expect(
      await screen.findByText(/pick a generic stock item/i),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("locks quantity to 0 when kind is unavailable", async () => {
    const user = userEvent.setup();
    render(
      <AssembleBasketForm items={[fakeItem()]} onSubmit={() => {}} />,
    );
    await user.click(screen.getByTestId("kind-it-1"));
    await user.click(screen.getByRole("option", { name: /unavailable/i }));
    const qty = screen.getByTestId("qty-it-1") as HTMLInputElement;
    expect(qty.value).toBe("0");
    expect(qty.disabled).toBe(true);
  });

  it("locks quantity to 0 when kind is deferred", async () => {
    const user = userEvent.setup();
    render(
      <AssembleBasketForm items={[fakeItem()]} onSubmit={() => {}} />,
    );
    await user.click(screen.getByTestId("kind-it-1"));
    await user.click(screen.getByRole("option", { name: /hold for later/i }));
    const qty = screen.getByTestId("qty-it-1") as HTMLInputElement;
    expect(qty.value).toBe("0");
    expect(qty.disabled).toBe(true);
  });

  it("blocks quantity above prescribed", async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    render(
      <AssembleBasketForm items={[fakeItem()]} onSubmit={onSubmit} />,
    );
    const qty = screen.getByTestId("qty-it-1") as HTMLInputElement;
    // fireEvent.change updates the DOM value + React state in one
    // shot. We avoid `userEvent.type` here because chaining `clear`
    // + `type` on a `<input type="number" max=14>` is unreliable in
    // jsdom — the synthetic value can end up clamped before the
    // submit handler ever sees the over-the-top quantity.
    fireEvent.change(qty, { target: { value: "100" } });
    await user.click(screen.getByTestId("assemble-submit"));
    expect(
      await screen.findByText(/cannot exceed the prescribed quantity/i),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("renders the page-level error when provided", () => {
    render(
      <AssembleBasketForm
        items={[fakeItem()]}
        pageError="Server says: missing_prescription_items"
        onSubmit={() => {}}
      />,
    );
    expect(screen.getByTestId("assemble-error")).toHaveTextContent(
      /missing_prescription_items/,
    );
  });

  it("submits generic substitution with the chosen stock item", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const item = fakeItem({
      genericAlternatives: [
        {
          stockItemId: "stk-gen-1",
          medicationCode: "AMX-500-GEN",
          medicationCodeSystem: "atc",
          medicationName: "Amoxicillin GenA",
          activeSubstance: null,
          quantityAvailable: 50,
          unitCost: 1,
          salePrice: 1.5,
          reimbursementRate: 0.65,
        },
      ],
    });
    const user = userEvent.setup();
    render(<AssembleBasketForm items={[item]} onSubmit={onSubmit} />);

    await user.click(screen.getByTestId("kind-it-1"));
    await user.click(screen.getByRole("option", { name: /generic/i }));
    await user.click(screen.getByTestId("stock-it-1"));
    await user.click(
      screen.getByRole("option", { name: /Amoxicillin GenA/i }),
    );
    await user.click(screen.getByTestId("assemble-submit"));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    const payload = onSubmit.mock.calls[0]?.[0];
    expect(payload.items[0].fulfilmentKind).toBe("generic");
    expect(payload.items[0].stockItemId).toBe("stk-gen-1");
  });

  it("submits unavailable line with quantity = 0", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(
      <AssembleBasketForm items={[fakeItem()]} onSubmit={onSubmit} />,
    );
    await user.click(screen.getByTestId("kind-it-1"));
    await user.click(screen.getByRole("option", { name: /unavailable/i }));
    await user.click(screen.getByTestId("assemble-submit"));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0]?.[0].items[0].fulfilmentKind).toBe(
      "unavailable",
    );
    expect(onSubmit.mock.calls[0]?.[0].items[0].quantity).toBe(0);
  });

  it("submits deferred line with quantity = 0", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(
      <AssembleBasketForm items={[fakeItem()]} onSubmit={onSubmit} />,
    );
    await user.click(screen.getByTestId("kind-it-1"));
    await user.click(screen.getByRole("option", { name: /hold for later/i }));
    await user.click(screen.getByTestId("assemble-submit"));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0]?.[0].items[0].fulfilmentKind).toBe(
      "deferred",
    );
  });

  it("rehydrates fulfilment kind from saved order status when API omits fulfilmentKind", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(
      <AssembleBasketForm
        items={[fakeItem()]}
        existingOrder={{
          order: {
            id: "ord-1",
            pharmacyTenantId: "ph-1",
            patientId: "pat-1",
            prescriptionId: "rx-1",
            inboxId: "inbox-1",
            status: "draft",
            patientDueAmount: null,
            currencyCode: "EUR",
            partialOrderReason: null,
            createdAt: "2026-01-01T00:00:00.000Z",
            updatedAt: "2026-01-01T00:00:00.000Z",
            assembledAt: "2026-01-01T00:00:00.000Z",
            lockedForPaymentAt: null,
            paidAt: null,
            cancelledAt: null,
            cancellationReason: null,
          },
          items: [
            {
              id: "line-1",
              orderId: "ord-1",
              prescriptionItemId: "it-1",
              stockItemId: null,
              isGenericSubstitution: false,
              status: "selected",
              quantity: 14,
              dispensedMedicationCode: "AMX-500",
              dispensedMedicationName: "Amoxicillin 500 mg",
              unitPrice: 2.5,
              reimbursementRate: 0.65,
              unavailableReason: null,
              patientChoice: null,
              createdAt: "2026-01-01T00:00:00.000Z",
              updatedAt: "2026-01-01T00:00:00.000Z",
            },
          ],
          kindCounts: {
            exact: 1,
            generic: 0,
            unavailable: 0,
            deferred: 0,
          },
          patientChoiceCounts: {
            accepted_generic: 0,
            refused_generic: 0,
            wants_later_delivery: 0,
            transfer_remaining_to_other_pharmacy: 0,
          },
        }}
        onSubmit={onSubmit}
      />,
    );

    await user.click(screen.getByTestId("assemble-submit"));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0]?.[0].items[0].fulfilmentKind).toBe("exact");
    expect(screen.getByTestId("assemble-saved-banner")).toBeTruthy();
  });
});

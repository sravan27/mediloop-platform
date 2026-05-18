/**
 * Draft supplier order create form — B2B catalogue or manual line (Track A P5).
 */

import * as React from "react";
import { useQuery } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  searchPharmacySupplierProducts,
  type ApiPharmacyB2bCatalogProduct,
} from "@/services/pharmacySupplierApi";

export interface SupplierOrderCreatePayload {
  notes?: string;
  supplierId?: string;
  items: Array<{
    b2bSupplierProductId?: string;
    medicationCode?: string;
    medicationCodeSystem?: string;
    medicationName?: string;
    quantityOrdered: number;
  }>;
}

export interface PharmacySupplierOrderCreateFormProps {
  disabled?: boolean;
  onSubmit: (payload: SupplierOrderCreatePayload) => void;
  onCancel: () => void;
}

export function PharmacySupplierOrderCreateForm({
  disabled = false,
  onSubmit,
  onCancel,
}: PharmacySupplierOrderCreateFormProps) {
  const [lineMode, setLineMode] = React.useState<"catalog" | "manual">("catalog");
  const [catalogSearch, setCatalogSearch] = React.useState("");
  const [selectedProduct, setSelectedProduct] =
    React.useState<ApiPharmacyB2bCatalogProduct | null>(null);
  const [medCode, setMedCode] = React.useState("");
  const [medSystem, setMedSystem] = React.useState("CIP13");
  const [medName, setMedName] = React.useState("");
  const [quantity, setQuantity] = React.useState("");
  const [notes, setNotes] = React.useState("");

  const catalogQuery = useQuery({
    queryKey: ["pharmacy-supplier-catalog", catalogSearch],
    queryFn: () =>
      searchPharmacySupplierProducts({
        search: catalogSearch.trim() || undefined,
        limit: 20,
      }),
    enabled: lineMode === "catalog" && catalogSearch.trim().length >= 2,
  });

  const estimatedLineTotal =
    lineMode === "catalog" && selectedProduct && Number(quantity) > 0
      ? Number(selectedProduct.unitPrice) * Number(quantity)
      : null;

  const canSubmit =
    Number(quantity) > 0 &&
    (lineMode === "catalog"
      ? Boolean(selectedProduct)
      : Boolean(medName.trim() && medCode.trim()));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={lineMode === "catalog" ? "default" : "outline"}
          onClick={() => setLineMode("catalog")}
        >
          From B2B catalogue
        </Button>
        <Button
          type="button"
          size="sm"
          variant={lineMode === "manual" ? "default" : "outline"}
          onClick={() => setLineMode("manual")}
        >
          Manual line
        </Button>
      </div>

      {lineMode === "catalog" ? (
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="catalog-search">Search catalogue</Label>
            <Input
              id="catalog-search"
              placeholder="SKU or product name (min. 2 characters)"
              value={catalogSearch}
              onChange={(e) => {
                setCatalogSearch(e.target.value);
                setSelectedProduct(null);
              }}
            />
          </div>
          {catalogQuery.isFetching && (
            <p className="text-sm text-muted-foreground">Searching…</p>
          )}
          {catalogQuery.data?.items && catalogQuery.data.items.length > 0 && (
            <ul className="max-h-48 space-y-1 overflow-y-auto rounded-md border p-2">
              {catalogQuery.data.items.map((product) => (
                <li key={product.productId}>
                  <button
                    type="button"
                    className={`w-full rounded px-2 py-1.5 text-left text-sm hover:bg-muted ${
                      selectedProduct?.productId === product.productId
                        ? "bg-muted font-medium"
                        : ""
                    }`}
                    onClick={() => setSelectedProduct(product)}
                  >
                    <span className="font-medium">{product.displayName}</span>
                    <span className="block text-xs text-muted-foreground">
                      {product.supplierTradingName ?? product.supplierLegalName}
                      {" · "}
                      {product.supplierSku}
                      {" · "}
                      {product.unitPrice} {product.currency}
                      {" · pack "}
                      {product.packSize}
                      {" · "}
                      {product.regulatoryType.replace(/_/g, " ")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {selectedProduct && (
            <p className="text-sm text-muted-foreground">
              Selected: {selectedProduct.displayName} ({selectedProduct.supplierSku})
            </p>
          )}
          <div className="space-y-2">
            <Label htmlFor="qty-catalog">Quantity</Label>
            <Input
              id="qty-catalog"
              type="number"
              min={selectedProduct?.minimumOrderQuantity ?? 1}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </div>
          {estimatedLineTotal != null && selectedProduct && (
            <p className="text-sm font-medium" data-testid="catalog-line-total">
              Estimated line total: {estimatedLineTotal.toFixed(2)}{" "}
              {selectedProduct.currency}
            </p>
          )}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="med-name">Medication name</Label>
            <Input
              id="med-name"
              value={medName}
              onChange={(e) => setMedName(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="med-code">Code</Label>
            <Input
              id="med-code"
              value={medCode}
              onChange={(e) => setMedCode(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="med-system">Code system</Label>
            <Input
              id="med-system"
              value={medSystem}
              onChange={(e) => setMedSystem(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="qty">Quantity</Label>
            <Input
              id="qty"
              type="number"
              min={1}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </div>
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="order-notes">Notes (optional)</Label>
        <Input
          id="order-notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>

      <div className="flex gap-2">
        <Button
          disabled={disabled || !canSubmit}
          onClick={() => {
            if (!canSubmit) return;
            onSubmit({
              notes: notes.trim() || undefined,
              supplierId:
                lineMode === "catalog" && selectedProduct
                  ? selectedProduct.supplierTenantId
                  : undefined,
              items: [
                lineMode === "catalog" && selectedProduct
                  ? {
                      b2bSupplierProductId: selectedProduct.productId,
                      quantityOrdered: Number(quantity),
                    }
                  : {
                      medicationCode: medCode.trim(),
                      medicationCodeSystem: medSystem,
                      medicationName: medName.trim(),
                      quantityOrdered: Number(quantity),
                    },
              ],
            });
          }}
        >
          Create draft
        </Button>
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

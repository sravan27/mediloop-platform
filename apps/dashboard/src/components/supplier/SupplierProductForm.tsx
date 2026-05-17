/**
 * Create / edit B2B supplier catalogue product.
 */

import * as React from "react";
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
import {
  REGULATION_TYPE_OPTIONS,
  isRxRegulationType,
} from "@/lib/supplier/supplierProductCopy";
import type {
  ApiSanitizedSupplierProduct,
  ProductRegulationType,
  SupplierProductAvailability,
  SupplierProductStatus,
  SupplierProductWriteBody,
} from "@/services/supplierProductsApi";

export interface SupplierProductFormProps {
  initial?: ApiSanitizedSupplierProduct | null;
  readOnly?: boolean;
  saving?: boolean;
  onSubmit: (body: SupplierProductWriteBody) => void;
  onCancel?: () => void;
}

const AVAILABILITY: SupplierProductAvailability[] = [
  "available",
  "limited",
  "out_of_stock",
  "discontinued",
];

const STATUSES: SupplierProductStatus[] = [
  "draft",
  "active",
  "suspended",
  "discontinued",
];

export function SupplierProductForm({
  initial,
  readOnly = false,
  saving = false,
  onSubmit,
  onCancel,
}: SupplierProductFormProps) {
  const [supplierSku, setSupplierSku] = React.useState(initial?.supplierSku ?? "");
  const [displayName, setDisplayName] = React.useState(initial?.displayName ?? "");
  const [description, setDescription] = React.useState(initial?.description ?? "");
  const [unitPrice, setUnitPrice] = React.useState(initial?.unitPrice ?? "");
  const [currency, setCurrency] = React.useState(initial?.currency ?? "EUR");
  const [minimumOrderQuantity, setMinimumOrderQuantity] = React.useState(
    String(initial?.minimumOrderQuantity ?? 1),
  );
  const [packSize, setPackSize] = React.useState(String(initial?.packSize ?? 1));
  const [availabilityStatus, setAvailabilityStatus] = React.useState<
    SupplierProductAvailability
  >(initial?.availabilityStatus ?? "available");
  const [regulatoryType, setRegulatoryType] = React.useState<ProductRegulationType>(
    initial?.regulatoryType ?? "otc",
  );
  const [status, setStatus] = React.useState<SupplierProductStatus>(
    initial?.status ?? "draft",
  );
  const [medicationCatalogId, setMedicationCatalogId] = React.useState(
    initial?.medicationCatalogId ?? "",
  );

  const rxSelected = isRxRegulationType(regulatoryType);
  const disabled = readOnly || saving;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    onSubmit({
      supplierSku,
      displayName,
      description: description.trim() || null,
      unitPrice: Number(unitPrice),
      currency,
      minimumOrderQuantity: Number(minimumOrderQuantity) || 1,
      packSize: Number(packSize) || 1,
      availabilityStatus,
      regulatoryType,
      status,
      medicationCatalogId: medicationCatalogId.trim() || null,
    });
  };

  return (
    <form className="space-y-4" onSubmit={handleSubmit} data-testid="supplier-product-form">
      {rxSelected && (
        <div
          className="rounded-md border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm text-indigo-950"
          data-testid="rx-b2b-notice"
        >
          Prescription-class products are listed for B2B pharmacy reference only.
          They cannot be published to the public marketplace or sold to patients via
          this catalogue.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="supplier-sku">Supplier SKU</Label>
          <Input
            id="supplier-sku"
            value={supplierSku}
            disabled={disabled}
            onChange={(e) => setSupplierSku(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="display-name">Display name</Label>
          <Input
            id="display-name"
            value={displayName}
            disabled={disabled}
            onChange={(e) => setDisplayName(e.target.value)}
          />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="description">Description</Label>
          <Textarea
            id="description"
            value={description}
            disabled={disabled}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="unit-price">Unit price</Label>
          <Input
            id="unit-price"
            type="number"
            min={0}
            step="0.01"
            value={unitPrice}
            disabled={disabled}
            onChange={(e) => setUnitPrice(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="currency">Currency</Label>
          <Input
            id="currency"
            maxLength={3}
            value={currency}
            disabled={disabled}
            onChange={(e) => setCurrency(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="moq">Minimum order qty</Label>
          <Input
            id="moq"
            type="number"
            min={1}
            value={minimumOrderQuantity}
            disabled={disabled}
            onChange={(e) => setMinimumOrderQuantity(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="pack-size">Pack size</Label>
          <Input
            id="pack-size"
            type="number"
            min={1}
            value={packSize}
            disabled={disabled}
            onChange={(e) => setPackSize(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label>Regulatory type</Label>
          <Select
            value={regulatoryType}
            disabled={disabled}
            onValueChange={(v) => setRegulatoryType(v as ProductRegulationType)}
          >
            <SelectTrigger data-testid="regulatory-type-select">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {REGULATION_TYPE_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            {REGULATION_TYPE_OPTIONS.find((o) => o.value === regulatoryType)?.hint}
          </p>
        </div>
        <div className="space-y-2">
          <Label>Catalogue status</Label>
          <Select
            value={status}
            disabled={disabled}
            onValueChange={(v) => setStatus(v as SupplierProductStatus)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Availability</Label>
          <Select
            value={availabilityStatus}
            disabled={disabled}
            onValueChange={(v) =>
              setAvailabilityStatus(v as SupplierProductAvailability)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {AVAILABILITY.map((a) => (
                <SelectItem key={a} value={a}>
                  {a.replace(/_/g, " ")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="medication-catalog-id">
            Medication catalog ID (optional)
          </Label>
          <Input
            id="medication-catalog-id"
            value={medicationCatalogId}
            disabled={disabled}
            placeholder="UUID link to clinical catalog"
            onChange={(e) => setMedicationCatalogId(e.target.value)}
          />
        </div>
      </div>

      {!readOnly && (
        <div className="flex gap-2">
          <Button type="submit" disabled={saving} data-testid="supplier-product-save">
            {saving ? "Saving…" : "Save product"}
          </Button>
          {onCancel && (
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
          )}
        </div>
      )}
    </form>
  );
}

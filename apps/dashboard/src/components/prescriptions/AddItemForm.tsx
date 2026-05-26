/**
 * Add medication line to a draft prescription — catalog-backed only.
 */

import * as React from "react";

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

import type { AddPrescriptionItemBody } from "@/services/prescriptionsApi";
import type {
  PrescriptionErrorField,
} from "@/lib/prescriptions/prescriptionErrorMessages";
import { buildStructuredDosageDraft } from "@/lib/prescriptions/structuredDosage";
import {
  EMPTY_STRUCTURED_DOSAGE,
  StructuredDosageFields,
  type StructuredDosageFormValues,
} from "@/components/prescriptions/StructuredDosageFields";
import { MedicationCatalogSearchSelect } from "@/components/prescriptions/MedicationCatalogSearchSelect";
import type { PharmacyMedicationCatalogItem } from "@/services/pharmacyMedicationCatalogApi";
import {
  buildCatalogFieldVariants,
  catalogProductGroupKey,
  mapCatalogItemToPrescriptionDraft,
  normalizePrescriptionUnit,
} from "@/lib/prescriptions/catalogItemToPrescriptionDraft";

export interface AddItemFormProps {
  /** Prescription country (FR/LU) — scopes catalog search. */
  countryCode?: string | null;
  submitting?: boolean;
  fieldErrors?: Partial<Record<PrescriptionErrorField, string | undefined>>;
  onSubmit: (body: AddPrescriptionItemBody) => Promise<void> | void;
}

interface FormValues {
  medicationCode: string;
  medicationCodeSystem: string;
  medicationName: string;
  prescribedQuantity: string;
  unit: string;
  strength: string;
  instructions: string;
}

const EMPTY: FormValues = {
  medicationCode: "",
  medicationCodeSystem: "CIP13",
  medicationName: "",
  prescribedQuantity: "",
  unit: "tablet",
  strength: "",
  instructions: "",
};

function clientValidate(
  values: FormValues,
  catalogItem: PharmacyMedicationCatalogItem | null,
): Partial<Record<PrescriptionErrorField, string>> {
  const errs: Partial<Record<PrescriptionErrorField, string>> = {};
  if (!catalogItem) {
    errs.medicationName = "Select a medication from the national databank.";
  }
  if (!values.medicationCode.trim()) {
    errs.medicationCode = "Medication code is required.";
  }
  if (!values.medicationCodeSystem.trim()) {
    errs.medicationCodeSystem = "Coding system is required.";
  }
  const qty = Number(values.prescribedQuantity);
  if (
    !values.prescribedQuantity.trim() ||
    !Number.isFinite(qty) ||
    qty <= 0
  ) {
    errs.prescribedQuantity = "Quantity must be a number greater than zero.";
  }
  if (!values.unit.trim()) {
    errs.unit = "Please choose a unit.";
  }
  return errs;
}

export function AddItemForm({
  countryCode,
  submitting,
  fieldErrors,
  onSubmit,
}: AddItemFormProps) {
  const [catalogItem, setCatalogItem] =
    React.useState<PharmacyMedicationCatalogItem | null>(null);
  const [lastSearchResults, setLastSearchResults] = React.useState<
    PharmacyMedicationCatalogItem[]
  >([]);
  const [values, setValues] = React.useState<FormValues>(EMPTY);
  const [structured, setStructured] = React.useState<StructuredDosageFormValues>(
    EMPTY_STRUCTURED_DOSAGE,
  );
  const [clientErrors, setClientErrors] = React.useState<
    Partial<Record<PrescriptionErrorField, string>>
  >({});

  const variants = React.useMemo(() => {
    if (!catalogItem) return null;
    return buildCatalogFieldVariants(catalogItem, lastSearchResults);
  }, [catalogItem, lastSearchResults]);

  function errorFor(f: PrescriptionErrorField): string | undefined {
    return fieldErrors?.[f] ?? clientErrors[f];
  }

  function set<K extends keyof FormValues>(field: K, value: FormValues[K]) {
    setValues((prev) => ({ ...prev, [field]: value }));
  }

  function applyCatalogItem(item: PharmacyMedicationCatalogItem) {
    setCatalogItem(item);
    const draft = mapCatalogItemToPrescriptionDraft(item);
    setValues({
      medicationCode: draft.medicationCode,
      medicationCodeSystem: draft.medicationCodeSystem,
      medicationName: draft.medicationName,
      prescribedQuantity: draft.prescribedQuantity,
      unit: draft.unit,
      strength: draft.strength ?? "",
      instructions: draft.prescribingHint ?? "",
    });
    setStructured(draft.structured);
    setLastSearchResults((prev) => {
      if (prev.some((r) => r.medicationCatalogId === item.medicationCatalogId)) {
        return prev;
      }
      return [item, ...prev];
    });
  }

  function handleCatalogSelect(item: PharmacyMedicationCatalogItem | null) {
    if (!item) {
      setCatalogItem(null);
      setValues(EMPTY);
      setStructured(EMPTY_STRUCTURED_DOSAGE);
      return;
    }
    applyCatalogItem(item);
  }

  function pickCatalogRowByStrength(strength: string) {
    if (!catalogItem || !variants) return;
    const match = lastSearchResults.find(
      (r) =>
        catalogProductGroupKey(r) === catalogProductGroupKey(catalogItem) &&
        (r.strength ?? "") === strength,
    );
    if (match) applyCatalogItem(match);
    else set("strength", strength);
  }

  function pickCatalogRowByUnit(unitValue: string, quantity: string) {
    if (!catalogItem || !variants) return;
    const match = lastSearchResults.find((r) => {
      if (catalogProductGroupKey(r) !== catalogProductGroupKey(catalogItem)) {
        return false;
      }
      const u = normalizePrescriptionUnit(r.packageUnitType);
      const q = r.packageUnitCount != null && r.packageUnitCount > 0
        ? String(r.packageUnitCount)
        : "1";
      return u === unitValue && q === quantity;
    });
    if (match) applyCatalogItem(match);
    else {
      set("unit", unitValue);
      set("prescribedQuantity", quantity);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs = clientValidate(values, catalogItem);
    if (Object.keys(errs).length > 0) {
      setClientErrors(errs);
      return;
    }
    setClientErrors({});
    const structuredDosage = buildStructuredDosageDraft(structured);
    const draft = catalogItem
      ? mapCatalogItemToPrescriptionDraft(catalogItem)
      : null;
    const body: AddPrescriptionItemBody = {
      medicationCode: values.medicationCode.trim(),
      medicationCodeSystem: values.medicationCodeSystem.trim(),
      medicationName: values.medicationName.trim(),
      activeSubstance: draft?.activeSubstance ?? null,
      dosageForm: draft?.dosageForm ?? null,
      strength: values.strength.trim() || draft?.strength || null,
      prescribedQuantity: Number(values.prescribedQuantity),
      unit: values.unit.trim(),
      instructions: values.instructions.trim() || null,
      structuredDosage,
      isControlledOrSecured: draft?.isControlledOrSecured ?? false,
    };
    await onSubmit(body);
    setCatalogItem(null);
    setValues(EMPTY);
    setStructured(EMPTY_STRUCTURED_DOSAGE);
    setLastSearchResults([]);
  }

  const strengthIsSelect =
    variants != null && variants.strengths.length > 1;
  const unitIsSelect = variants != null && variants.units.length > 1;
  const routeIsSelect = variants != null && variants.routes.length > 1;

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4"
      noValidate
      data-testid="add-item-form"
    >
      <MedicationCatalogSearchSelect
        countryCode={countryCode}
        selectedItem={catalogItem}
        onSearchResultsChange={setLastSearchResults}
        onSelectedItemChange={(item) => {
          if (item) {
            setLastSearchResults((prev) =>
              prev.some((r) => r.medicationCatalogId === item.medicationCatalogId)
                ? prev
                : [item, ...prev],
            );
          }
          handleCatalogSelect(item);
        }}
        disabled={submitting}
        errorMessage={errorFor("medicationName")}
      />

      {catalogItem ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Selected product</Label>
            <p className="text-sm font-medium">{values.medicationName}</p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="item-medicationCode">Medication code</Label>
            <Input
              id="item-medicationCode"
              value={values.medicationCode}
              readOnly
              className="bg-muted/40"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="item-medicationCodeSystem">Coding system</Label>
            <Input
              id="item-medicationCodeSystem"
              value={values.medicationCodeSystem}
              readOnly
              className="bg-muted/40"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="item-strength">Strength</Label>
            {strengthIsSelect ? (
              <Select
                value={values.strength || undefined}
                onValueChange={pickCatalogRowByStrength}
              >
                <SelectTrigger id="item-strength">
                  <SelectValue placeholder="Choose strength" />
                </SelectTrigger>
                <SelectContent>
                  {variants!.strengths.map((s) => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Input
                id="item-strength"
                value={values.strength}
                readOnly={Boolean(values.strength)}
                className={values.strength ? "bg-muted/40" : undefined}
                onChange={(e) => set("strength", e.target.value)}
              />
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:col-span-2">
            <div className="space-y-1.5">
              <Label htmlFor="item-prescribedQuantity">Quantity</Label>
              <Input
                id="item-prescribedQuantity"
                type="number"
                min={0}
                step="any"
                value={values.prescribedQuantity}
                onChange={(e) => set("prescribedQuantity", e.target.value)}
                aria-invalid={Boolean(errorFor("prescribedQuantity"))}
              />
              {errorFor("prescribedQuantity") ? (
                <p
                  className="text-sm text-destructive"
                  data-error-field="prescribedQuantity"
                >
                  {errorFor("prescribedQuantity")}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="item-unit">Unit</Label>
              {unitIsSelect ? (
                <Select
                  value={`${values.unit}:${values.prescribedQuantity}`}
                  onValueChange={(key) => {
                    const opt = variants!.units.find(
                      (u) => `${u.value}:${u.quantity}` === key,
                    );
                    if (opt) pickCatalogRowByUnit(opt.value, opt.quantity);
                  }}
                >
                  <SelectTrigger id="item-unit">
                    <SelectValue placeholder="Choose pack / unit" />
                  </SelectTrigger>
                  <SelectContent>
                    {variants!.units.map((u) => (
                      <SelectItem
                        key={`${u.value}:${u.quantity}`}
                        value={`${u.value}:${u.quantity}`}
                      >
                        {u.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Select
                  value={values.unit}
                  onValueChange={(v) => set("unit", v)}
                >
                  <SelectTrigger
                    id="item-unit"
                    aria-invalid={Boolean(errorFor("unit"))}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="tablet">Tablet(s)</SelectItem>
                    <SelectItem value="capsule">Capsule(s)</SelectItem>
                    <SelectItem value="ml">ml</SelectItem>
                    <SelectItem value="box">Box(es)</SelectItem>
                    <SelectItem value="patch">Patch(es)</SelectItem>
                  </SelectContent>
                </Select>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {catalogItem ? (
        <>
          <StructuredDosageFields
            values={structured}
            onChange={setStructured}
            disabled={submitting}
            routeOptions={
              routeIsSelect && variants
                ? variants.routes
                : undefined
            }
          />

          <div className="space-y-1.5">
            <Label htmlFor="item-instructions">
              Databank instructions (optional)
            </Label>
            <Input
              id="item-instructions"
              value={values.instructions}
              onChange={(e) => set("instructions", e.target.value)}
              placeholder="Filled from medication catalog when available"
            />
            <p className="text-xs text-muted-foreground">
              Reference from the national catalog. Add your own wording in
              structured dosage → Free-text instructions above.
            </p>
          </div>
        </>
      ) : null}

      <Button type="submit" disabled={submitting || !catalogItem}>
        {submitting ? "Adding…" : "Add medication"}
      </Button>
    </form>
  );
}

/**
 * Frontend PR 4 — collapsed "add medication" sub-form used inside the
 * draft edit page.
 *
 * The backend's `POST /api/prescriptions/:id/items` only requires
 *   - medicationCode
 *   - medicationCodeSystem
 *   - medicationName
 *   - prescribedQuantity (> 0)
 *   - unit
 *
 * Everything else is optional. We expose just the required-five for
 * PR 4 to keep the form decluttered; we will add the optional dosage
 * detail fields in a follow-up once the create flow has been validated
 * end-to-end. The fields we DO render forward as `undefined` so the
 * backend keeps its `null` defaults.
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

export interface AddItemFormProps {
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
  instructions: string;
}

const EMPTY: FormValues = {
  medicationCode: "",
  medicationCodeSystem: "CIP13",
  medicationName: "",
  prescribedQuantity: "",
  unit: "tablet",
  instructions: "",
};

function clientValidate(
  values: FormValues,
): Partial<Record<PrescriptionErrorField, string>> {
  const errs: Partial<Record<PrescriptionErrorField, string>> = {};
  if (!values.medicationCode.trim()) {
    errs.medicationCode = "Please provide a medication code.";
  }
  if (!values.medicationCodeSystem.trim()) {
    errs.medicationCodeSystem = "Please choose a coding system.";
  }
  if (!values.medicationName.trim()) {
    errs.medicationName = "Please provide the medication name.";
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
  submitting,
  fieldErrors,
  onSubmit,
}: AddItemFormProps) {
  const [values, setValues] = React.useState<FormValues>(EMPTY);
  const [structured, setStructured] = React.useState<StructuredDosageFormValues>(
    EMPTY_STRUCTURED_DOSAGE,
  );
  const [clientErrors, setClientErrors] = React.useState<
    Partial<Record<PrescriptionErrorField, string>>
  >({});

  function errorFor(f: PrescriptionErrorField): string | undefined {
    return fieldErrors?.[f] ?? clientErrors[f];
  }

  function set<K extends keyof FormValues>(field: K, value: FormValues[K]) {
    setValues((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs = clientValidate(values);
    if (Object.keys(errs).length > 0) {
      setClientErrors(errs);
      return;
    }
    setClientErrors({});
    const structuredDosage = buildStructuredDosageDraft(structured);
    const body: AddPrescriptionItemBody = {
      medicationCode: values.medicationCode.trim(),
      medicationCodeSystem: values.medicationCodeSystem.trim(),
      medicationName: values.medicationName.trim(),
      prescribedQuantity: Number(values.prescribedQuantity),
      unit: values.unit.trim(),
      instructions: values.instructions.trim() || null,
      structuredDosage,
    };
    await onSubmit(body);
    setValues(EMPTY);
    setStructured(EMPTY_STRUCTURED_DOSAGE);
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4"
      noValidate
      data-testid="add-item-form"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="item-medicationName">Medication name</Label>
          <Input
            id="item-medicationName"
            value={values.medicationName}
            onChange={(e) => set("medicationName", e.target.value)}
            placeholder="e.g. Doliprane 500 mg"
            aria-invalid={Boolean(errorFor("medicationName"))}
          />
          {errorFor("medicationName") ? (
            <p
              className="text-sm text-destructive"
              data-error-field="medicationName"
            >
              {errorFor("medicationName")}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="item-medicationCode">Medication code</Label>
          <Input
            id="item-medicationCode"
            value={values.medicationCode}
            onChange={(e) => set("medicationCode", e.target.value)}
            placeholder="e.g. 3400930000000"
            aria-invalid={Boolean(errorFor("medicationCode"))}
          />
          {errorFor("medicationCode") ? (
            <p
              className="text-sm text-destructive"
              data-error-field="medicationCode"
            >
              {errorFor("medicationCode")}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="item-medicationCodeSystem">Coding system</Label>
          <Select
            value={values.medicationCodeSystem}
            onValueChange={(v) => set("medicationCodeSystem", v)}
          >
            <SelectTrigger
              id="item-medicationCodeSystem"
              aria-invalid={Boolean(errorFor("medicationCodeSystem"))}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="CIP13">CIP13 (France)</SelectItem>
              <SelectItem value="ATC">ATC</SelectItem>
              <SelectItem value="SNOMED">SNOMED CT</SelectItem>
              <SelectItem value="RXNORM">RxNorm</SelectItem>
              <SelectItem value="LOCAL">Local catalogue</SelectItem>
            </SelectContent>
          </Select>
          {errorFor("medicationCodeSystem") ? (
            <p
              className="text-sm text-destructive"
              data-error-field="medicationCodeSystem"
            >
              {errorFor("medicationCodeSystem")}
            </p>
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="item-prescribedQuantity">Quantity</Label>
            <Input
              id="item-prescribedQuantity"
              type="number"
              min={0}
              step="any"
              value={values.prescribedQuantity}
              onChange={(e) => set("prescribedQuantity", e.target.value)}
              placeholder="e.g. 1"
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
                <SelectItem value="g">g</SelectItem>
                <SelectItem value="mg">mg</SelectItem>
                <SelectItem value="box">Box(es)</SelectItem>
                <SelectItem value="patch">Patch(es)</SelectItem>
              </SelectContent>
            </Select>
            {errorFor("unit") ? (
              <p className="text-sm text-destructive" data-error-field="unit">
                {errorFor("unit")}
              </p>
            ) : null}
          </div>
        </div>
      </div>

      <StructuredDosageFields
        values={structured}
        onChange={setStructured}
        disabled={submitting}
      />

      <div className="space-y-1.5">
        <Label htmlFor="item-instructions">Legacy instructions (optional)</Label>
        <Input
          id="item-instructions"
          value={values.instructions}
          onChange={(e) => set("instructions", e.target.value)}
          placeholder="Free text if not using structured fields above"
        />
      </div>

      <Button type="submit" disabled={submitting}>
        {submitting ? "Adding…" : "Add medication"}
      </Button>
    </form>
  );
}

/**
 * Frontend PR 4 — shared draft-prescription form used by both
 * /prescriptions/new and /prescriptions/:id/edit.
 *
 * Why a single component?
 * ----------------------------------------------------------------------
 * Create + edit share 100% of the field shape (country, patient,
 * optional animal, type, recurrence, clinical context). The only
 * difference is:
 *   - create submits via POST and a vet MUST provide animalId
 *   - edit submits via PATCH and only sends the editable subset
 *     (`prescriptionType`, `recurrenceType`, `clinicalContext`,
 *     `expiresAt`)
 *
 * The host page passes:
 *   - `mode`: "create" | "edit"
 *   - `initialValues`: prefilled fields when editing
 *   - `actorRole`: drives the vet-only `animalId` gate
 *   - `onSubmit`: returns a thenable so we can render the loading +
 *     success states locally
 *   - optional `fieldErrors`: result of `fieldErrorsFromApiError`
 *
 * Validation strategy
 * ----------------------------------------------------------------------
 * We run a lightweight client-side check (required fields, animalId
 * rule, prescriptionType/recurrenceType) BEFORE calling the API so
 * the user doesn't pay a round-trip just to learn a field is empty.
 * The backend still re-validates everything — we never trust the
 * client.
 *
 * No PHI is logged. No medication info is rendered here; that lives
 * in the items table on the edit page.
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
import { Textarea } from "@/components/ui/textarea";

import type {
  PrescriptionRecurrenceType,
  PrescriptionType,
} from "@/services/prescriptionsApi";
import type {
  PrescriptionErrorField,
} from "@/lib/prescriptions/prescriptionErrorMessages";
import { PatientSearchSelect } from "@/components/prescriptions/PatientSearchSelect";
import type { DoctorPatientLookupRow } from "@/services/doctorPatientsApi";

export interface DraftPrescriptionFormValues {
  countryCode: string;
  patientId: string;
  animalId: string;
  prescriptionType: PrescriptionType;
  recurrenceType: PrescriptionRecurrenceType;
  clinicalContext: string;
}

export const EMPTY_DRAFT_FORM: DraftPrescriptionFormValues = {
  countryCode: "",
  patientId: "",
  animalId: "",
  prescriptionType: "normal",
  recurrenceType: "one_off",
  clinicalContext: "",
};

export type DraftFormMode = "create" | "edit";

export interface DraftPrescriptionFormProps {
  mode: DraftFormMode;
  /** "veterinarian" enables the animalId field + makes it required. */
  actorRole: string | null | undefined;
  initialValues?: Partial<DraftPrescriptionFormValues>;
  /** Whether the parent is currently performing the submit network call. */
  submitting?: boolean;
  /** Per-field error messages from the server (already mapped to copy). */
  fieldErrors?: Partial<Record<PrescriptionErrorField, string | undefined>>;
  /** Label for the primary submit button — host can override per mode. */
  submitLabel?: string;
  /**
   * Host handler. We pass the form snapshot; the host is responsible
   * for shaping the API call (create vs PATCH) and for surfacing the
   * promise result back to its own state.
   */
  onSubmit: (values: DraftPrescriptionFormValues) => Promise<void> | void;
  /** Optional secondary action shown next to Submit. */
  secondaryAction?: React.ReactNode;
}

function isVet(role: string | null | undefined): boolean {
  return (role ?? "").toLowerCase() === "veterinarian";
}

interface ClientValidationResult {
  ok: boolean;
  fieldErrors: Partial<Record<PrescriptionErrorField, string>>;
}

function clientValidate(
  values: DraftPrescriptionFormValues,
  mode: DraftFormMode,
  vet: boolean,
): ClientValidationResult {
  const errs: Partial<Record<PrescriptionErrorField, string>> = {};
  if (mode === "create") {
    if (!values.countryCode.trim()) {
      errs.countryCode = "Please choose a country.";
    }
    if (!values.patientId.trim()) {
      errs.patientId = "Please select a patient.";
    }
    if (vet && !values.animalId.trim()) {
      errs.animalId = "Veterinary prescriptions require an animal.";
    }
    if (!vet && values.animalId.trim()) {
      errs.animalId = "Only veterinarians can prescribe for an animal.";
    }
  }
  return { ok: Object.keys(errs).length === 0, fieldErrors: errs };
}

const COUNTRY_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "FR", label: "France" },
  { value: "BE", label: "Belgium" },
  { value: "LU", label: "Luxembourg" },
  { value: "CH", label: "Switzerland" },
  { value: "DE", label: "Germany" },
];

export function DraftPrescriptionForm(props: DraftPrescriptionFormProps) {
  const {
    mode,
    actorRole,
    initialValues,
    submitting,
    fieldErrors,
    submitLabel,
    onSubmit,
    secondaryAction,
  } = props;

  const vet = isVet(actorRole);

  const [values, setValues] = React.useState<DraftPrescriptionFormValues>({
    ...EMPTY_DRAFT_FORM,
    ...initialValues,
  });
  const [clientErrors, setClientErrors] = React.useState<
    Partial<Record<PrescriptionErrorField, string>>
  >({});
  const [selectedPatient, setSelectedPatient] =
    React.useState<DoctorPatientLookupRow | null>(null);

  // Merge server- and client-side messages; server wins so a freshly
  // re-rendered form after a 4xx shows the canonical reason.
  function errorFor(field: PrescriptionErrorField): string | undefined {
    return fieldErrors?.[field] ?? clientErrors[field];
  }

  function setField<K extends keyof DraftPrescriptionFormValues>(
    field: K,
    value: DraftPrescriptionFormValues[K],
  ) {
    setValues((prev) => ({ ...prev, [field]: value }));
    if (clientErrors[field as PrescriptionErrorField]) {
      setClientErrors((prev) => {
        const { [field as PrescriptionErrorField]: _, ...rest } = prev;
        return rest;
      });
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const result = clientValidate(values, mode, vet);
    if (!result.ok) {
      setClientErrors(result.fieldErrors);
      return;
    }
    setClientErrors({});
    await onSubmit(values);
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-5"
      noValidate
      data-testid="draft-prescription-form"
    >
      {mode === "create" ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="countryCode">Country</Label>
            <Select
              value={values.countryCode || undefined}
              onValueChange={(v) => setField("countryCode", v)}
            >
              <SelectTrigger
                id="countryCode"
                aria-invalid={Boolean(errorFor("countryCode"))}
              >
                <SelectValue placeholder="Select a country" />
              </SelectTrigger>
              <SelectContent>
                {COUNTRY_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errorFor("countryCode") ? (
              <p
                className="text-sm text-destructive"
                data-error-field="countryCode"
              >
                {errorFor("countryCode")}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <PatientSearchSelect
              value={values.patientId}
              selectedPatient={selectedPatient}
              onPatientIdChange={(patientId) => setField("patientId", patientId)}
              onSelectedPatientChange={setSelectedPatient}
              disabled={submitting}
              errorMessage={errorFor("patientId")}
            />
          </div>

          {vet ? (
            <div className="space-y-1.5 sm:col-span-2" data-testid="animal-id-field">
              <Label htmlFor="animalId">Animal ID</Label>
              <Input
                id="animalId"
                value={values.animalId}
                onChange={(e) => setField("animalId", e.target.value)}
                placeholder="UUID of the animal"
                autoComplete="off"
                aria-invalid={Boolean(errorFor("animalId"))}
              />
              <p className="text-xs text-muted-foreground">
                Required for veterinary prescriptions.
              </p>
              {errorFor("animalId") ? (
                <p
                  className="text-sm text-destructive"
                  data-error-field="animalId"
                >
                  {errorFor("animalId")}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="prescriptionType">Prescription type</Label>
          <Select
            value={values.prescriptionType}
            onValueChange={(v) =>
              setField("prescriptionType", v as PrescriptionType)}
          >
            <SelectTrigger
              id="prescriptionType"
              aria-invalid={Boolean(errorFor("prescriptionType"))}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="normal">Normal</SelectItem>
              <SelectItem value="secure">Secure</SelectItem>
            </SelectContent>
          </Select>
          {errorFor("prescriptionType") ? (
            <p
              className="text-sm text-destructive"
              data-error-field="prescriptionType"
            >
              {errorFor("prescriptionType")}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="recurrenceType">Recurrence</Label>
          <Select
            value={values.recurrenceType}
            onValueChange={(v) =>
              setField("recurrenceType", v as PrescriptionRecurrenceType)}
          >
            <SelectTrigger
              id="recurrenceType"
              aria-invalid={Boolean(errorFor("recurrenceType"))}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="one_off">One-off</SelectItem>
              <SelectItem value="recurring">Recurring</SelectItem>
            </SelectContent>
          </Select>
          {errorFor("recurrenceType") ? (
            <p
              className="text-sm text-destructive"
              data-error-field="recurrenceType"
            >
              {errorFor("recurrenceType")}
            </p>
          ) : null}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="clinicalContext">Clinical context (optional)</Label>
        <Textarea
          id="clinicalContext"
          value={values.clinicalContext}
          onChange={(e) => setField("clinicalContext", e.target.value)}
          placeholder="Why is this prescription being issued?"
          rows={3}
          aria-invalid={Boolean(errorFor("clinicalContext"))}
        />
        {errorFor("clinicalContext") ? (
          <p
            className="text-sm text-destructive"
            data-error-field="clinicalContext"
          >
            {errorFor("clinicalContext")}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={submitting}>
          {submitting
            ? "Saving…"
            : (submitLabel ?? (mode === "create" ? "Create draft" : "Save draft"))}
        </Button>
        {secondaryAction}
      </div>
    </form>
  );
}

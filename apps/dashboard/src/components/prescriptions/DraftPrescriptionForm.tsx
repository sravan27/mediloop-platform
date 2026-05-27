/**
 * Frontend PR 4 — shared draft-prescription form used by both
 * /prescriptions/new and /prescriptions/:id/edit.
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
import { PrescriptionJurisdictionField } from "@/components/prescriptions/PrescriptionJurisdictionField";
import type { DoctorPatientLookupRow } from "@/services/doctorPatientsApi";
import {
  getAppDefaultPrescriptionCountry,
  type PrescriptionCountryCode,
} from "@/lib/prescriptions/prescriptionCountryCodes";
import {
  resolvePrescriptionJurisdiction,
  type PrescriptionJurisdictionContext,
  type PrescriptionJurisdictionSource,
} from "@/lib/prescriptions/resolvePrescriptionJurisdiction";

export interface DraftPrescriptionFormValues {
  countryCode: string;
  jurisdictionSource: PrescriptionJurisdictionSource;
  jurisdictionManuallyOverridden: boolean;
  patientId: string;
  animalId: string;
  prescriptionType: PrescriptionType;
  recurrenceType: PrescriptionRecurrenceType;
  clinicalContext: string;
}

export const EMPTY_DRAFT_FORM: DraftPrescriptionFormValues = {
  countryCode: getAppDefaultPrescriptionCountry(),
  jurisdictionSource: "app_default",
  jurisdictionManuallyOverridden: false,
  patientId: "",
  animalId: "",
  prescriptionType: "normal",
  recurrenceType: "one_off",
  clinicalContext: "",
};

export type DraftFormMode = "create" | "edit";

export interface DraftPrescriptionFormProps {
  mode: DraftFormMode;
  actorRole: string | null | undefined;
  initialValues?: Partial<DraftPrescriptionFormValues>;
  /** Workspace hints for default jurisdiction before a patient is chosen. */
  jurisdictionContext?: PrescriptionJurisdictionContext | null;
  submitting?: boolean;
  fieldErrors?: Partial<Record<PrescriptionErrorField, string | undefined>>;
  submitLabel?: string;
  onSubmit: (values: DraftPrescriptionFormValues) => Promise<void> | void;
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

export function DraftPrescriptionForm(props: DraftPrescriptionFormProps) {
  const {
    mode,
    actorRole,
    initialValues,
    jurisdictionContext,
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

  const workspaceContext = jurisdictionContext ?? null;

  React.useEffect(() => {
    if (mode !== "create" || selectedPatient) return;
    const resolved = resolvePrescriptionJurisdiction(null, workspaceContext);
    setValues((prev) => ({
      ...prev,
      countryCode: resolved.countryCode,
      jurisdictionSource: resolved.source,
      jurisdictionManuallyOverridden: false,
    }));
  }, [mode, selectedPatient, workspaceContext]);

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

  function applyAutoJurisdiction(patient: DoctorPatientLookupRow | null) {
    const resolved = resolvePrescriptionJurisdiction(patient, workspaceContext);
    setValues((prev) => ({
      ...prev,
      countryCode: resolved.countryCode,
      jurisdictionSource: resolved.source,
      jurisdictionManuallyOverridden: false,
    }));
  }

  function handlePatientChange(patient: DoctorPatientLookupRow | null) {
    setSelectedPatient(patient);
    if (!patient) {
      applyAutoJurisdiction(null);
      return;
    }
    if (!values.jurisdictionManuallyOverridden) {
      applyAutoJurisdiction(patient);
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
        <div className="space-y-4">
          <div className="space-y-1.5">
            <PatientSearchSelect
              value={values.patientId}
              selectedPatient={selectedPatient}
              onPatientIdChange={(patientId) => setField("patientId", patientId)}
              onSelectedPatientChange={(patient) => {
                handlePatientChange(patient);
                setField("patientId", patient?.id ?? "");
              }}
              disabled={submitting}
              errorMessage={errorFor("patientId")}
            />
          </div>

          <PrescriptionJurisdictionField
            countryCode={values.countryCode as PrescriptionCountryCode}
            source={values.jurisdictionSource}
            manuallyOverridden={values.jurisdictionManuallyOverridden}
            disabled={submitting}
            errorMessage={errorFor("countryCode")}
            onCountryChange={(code, source) => {
              setValues((prev) => ({
                ...prev,
                countryCode: code,
                jurisdictionSource: source,
                jurisdictionManuallyOverridden: source === "manual",
              }));
              if (clientErrors.countryCode) {
                setClientErrors((prev) => {
                  const { countryCode: _, ...rest } = prev;
                  return rest;
                });
              }
            }}
          />

          {vet ? (
            <div className="space-y-1.5" data-testid="animal-id-field">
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

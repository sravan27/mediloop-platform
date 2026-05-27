/**
 * Frontend PR 4 — /prescriptions/new
 *
 * Doctor (and vet) facing route to create a new draft prescription.
 *
 * Wiring decisions
 * ----------------------------------------------------------------------
 * 1. The page is gated behind `ProtectedRoute` at the AppRoutes level
 *    AND inside this component to a prescriber role — patients and
 *    pharmacists who somehow land here see a clean "not allowed"
 *    state instead of a 500 from the server.
 *
 * 2. On successful create we navigate straight to `/prescriptions/:id/edit`
 *    so the doctor can add items. We deliberately do NOT auto-sign /
 *    validate / route to pharmacy: those flows are scoped out of PR 4.
 *
 * 3. We never surface raw error text. Every server error goes through
 *    `fieldErrorsFromApiError` so the user sees the audited copy bank
 *    from `prescriptionErrorMessages.ts`.
 */

import * as React from "react";
import { useNavigate } from "react-router-dom";

import { useAuth } from "@/hooks/auth/useAuth";
import ProtectedRoute from "@/components/routing/ProtectedRoute";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ArrowLeft } from "lucide-react";

import {
  DraftPrescriptionForm,
  type DraftPrescriptionFormValues,
} from "@/components/prescriptions/DraftPrescriptionForm";
import {
  createPrescriptionDraft,
  PrescriptionsApiError,
  type CreatePrescriptionDraftBody,
} from "@/services/prescriptionsApi";
import {
  fieldErrorsFromApiError,
  pageErrorMessage,
  type PrescriptionErrorField,
} from "@/lib/prescriptions/prescriptionErrorMessages";
import { fetchDoctorPrescriptionJurisdictionContext } from "@/services/doctorPrescriptionContextApi";
import type { PrescriptionJurisdictionContext } from "@/lib/prescriptions/resolvePrescriptionJurisdiction";

const PRESCRIBER_ROLES = new Set([
  "doctor",
  "veterinarian",
  "superadmin",
]);

function PrescriptionNewPageInner() {
  const navigate = useNavigate();
  const { userRole } = useAuth();
  const role = (userRole ?? "").toLowerCase();
  const isPrescriber = PRESCRIBER_ROLES.has(role);

  const [submitting, setSubmitting] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<
    Partial<Record<PrescriptionErrorField, string | undefined>>
  >({});
  const [pageError, setPageError] = React.useState<string | null>(null);
  const [jurisdictionContext, setJurisdictionContext] = React.useState<
    PrescriptionJurisdictionContext | null
  >(null);

  React.useEffect(() => {
    let cancelled = false;
    void fetchDoctorPrescriptionJurisdictionContext()
      .then((ctx) => {
        if (cancelled) return;
        setJurisdictionContext({
          tenantCountryCode: ctx.tenantCountryCode,
          doctorCity: ctx.doctorCity,
        });
      })
      .catch(() => {
        if (!cancelled) setJurisdictionContext(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSubmit(values: DraftPrescriptionFormValues) {
    setSubmitting(true);
    setFieldErrors({});
    setPageError(null);
    try {
      const body: CreatePrescriptionDraftBody = {
        countryCode: values.countryCode.trim(),
        patientId: values.patientId.trim(),
        animalId: values.animalId.trim() ? values.animalId.trim() : null,
        prescriptionType: values.prescriptionType,
        recurrenceType: values.recurrenceType,
        clinicalContext: values.clinicalContext.trim()
          ? values.clinicalContext.trim()
          : null,
        jurisdictionSource: values.jurisdictionManuallyOverridden
          ? "manual"
          : values.jurisdictionSource,
      };
      const created = await createPrescriptionDraft(body);
      navigate(`/prescriptions/${created.id}/edit`, { replace: true });
    } catch (err) {
      const mapped = fieldErrorsFromApiError(err);
      setFieldErrors(mapped);
      if (mapped._form) {
        setPageError(mapped._form);
      } else if (err instanceof PrescriptionsApiError) {
        // Field-scoped error already shown inline; no banner needed.
        setPageError(null);
      } else {
        setPageError(pageErrorMessage(err));
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (!isPrescriber) {
    return (
      <div className="min-h-screen bg-muted/30 px-4 py-8">
        <div className="mx-auto max-w-2xl">
          <Card>
            <CardHeader>
              <CardTitle>Not available</CardTitle>
              <CardDescription>
                Your account is not allowed to create prescriptions.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant="outline" onClick={() => navigate(-1)}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted/30 px-4 py-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => navigate(-1)}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back
          </Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>New prescription draft</CardTitle>
            <CardDescription>
              Set up the patient and prescription type. You can add
              medications once the draft is saved.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {pageError ? (
              <div
                role="alert"
                className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
                data-testid="page-error"
              >
                {pageError}
              </div>
            ) : null}

            <DraftPrescriptionForm
              mode="create"
              actorRole={role}
              jurisdictionContext={jurisdictionContext}
              submitting={submitting}
              fieldErrors={fieldErrors}
              onSubmit={handleSubmit}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function PrescriptionNewPage() {
  return (
    <ProtectedRoute
      allowedRoles={[
        "doctor",
        "cabinet_owner",
        "doctor_owner",
        "veterinarian",
        "dentist",
        "midwife",
        "superadmin",
      ]}
    >
      <PrescriptionNewPageInner />
    </ProtectedRoute>
  );
}

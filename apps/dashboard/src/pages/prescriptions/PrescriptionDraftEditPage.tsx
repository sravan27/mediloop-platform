/**
 * Frontend PR 4 — /prescriptions/:id/edit
 *
 * Doctor-facing draft editor:
 *   - inline edit of `prescriptionType`, `recurrenceType`,
 *     `clinicalContext`
 *   - add a medication item (POST /api/prescriptions/:id/items)
 *   - cancel the whole draft (PATCH cancellationReason)
 *
 * The page intentionally never shows pharmacy / payment / delivery /
 * sign / route-to-pharmacy actions: those are scoped out of PR 4 and
 * out of the doctor's draft workspace at this stage of the flow.
 *
 * Status gate
 * ----------------------------------------------------------------------
 * Edits are only permitted while the prescription is in `draft` or
 * `clinically_validated`. The backend enforces this with the
 * `prescription_not_editable` code; the UI mirrors it so we don't
 * even show the forms when the draft has already moved on.
 */

import * as React from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";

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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { EmptyState } from "@/components/prescriptions/EmptyState";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import { PrescriptionStatusBadge } from "@/components/prescriptions/PrescriptionStatusBadge";
import {
  DraftPrescriptionForm,
  type DraftPrescriptionFormValues,
} from "@/components/prescriptions/DraftPrescriptionForm";
import { AddItemForm } from "@/components/prescriptions/AddItemForm";
import { CancelDraftModal } from "@/components/prescriptions/CancelDraftModal";
import { EditPrescriptionItemDialog } from "@/components/prescriptions/EditPrescriptionItemDialog";

import {
  addPrescriptionItem,
  cancelPrescriptionDraft,
  getPrescription,
  listPrescriptionItems,
  PrescriptionsApiError,
  updatePrescriptionDraft,
  updatePrescriptionItem,
  type AddPrescriptionItemBody,
  type ApiPrescription,
  type ApiPrescriptionItem,
  type UpdatePrescriptionDraftPatch,
  type UpdatePrescriptionItemBody,
} from "@/services/prescriptionsApi";
import {
  fieldErrorsFromApiError,
  pageErrorMessage,
  type PrescriptionErrorField,
} from "@/lib/prescriptions/prescriptionErrorMessages";

const EDITABLE_STATUSES = new Set<string>(["draft", "clinically_validated"]);

const PRESCRIBER_ROLES = new Set([
  "doctor",
  "veterinarian",
  "superadmin",
]);

function PrescriptionDraftEditPageInner() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { userRole } = useAuth();
  const role = (userRole ?? "").toLowerCase();
  const isPrescriber = PRESCRIBER_ROLES.has(role);

  const prescriptionQuery = useQuery({
    queryKey: ["prescriptions", "detail", id],
    queryFn: () => getPrescription(id!),
    enabled: Boolean(id) && isPrescriber,
  });

  const itemsQuery = useQuery({
    queryKey: ["prescriptions", "items", id],
    queryFn: () => listPrescriptionItems(id!),
    enabled: Boolean(id) && isPrescriber && prescriptionQuery.isSuccess,
  });

  // Local mutation state — we deliberately avoid `useMutation` here so
  // the per-form field-error mapping stays scoped to that form's
  // submit handler.
  const [draftSubmitting, setDraftSubmitting] = React.useState(false);
  const [draftFieldErrors, setDraftFieldErrors] = React.useState<
    Partial<Record<PrescriptionErrorField, string | undefined>>
  >({});
  const [draftPageError, setDraftPageError] = React.useState<string | null>(
    null,
  );

  const [itemSubmitting, setItemSubmitting] = React.useState(false);
  const [itemFieldErrors, setItemFieldErrors] = React.useState<
    Partial<Record<PrescriptionErrorField, string | undefined>>
  >({});
  const [itemPageError, setItemPageError] = React.useState<string | null>(
    null,
  );

  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [cancelSubmitting, setCancelSubmitting] = React.useState(false);
  const [cancelError, setCancelError] = React.useState<string | null>(null);

  const [editItem, setEditItem] = React.useState<ApiPrescriptionItem | null>(
    null,
  );
  const [editSubmitting, setEditSubmitting] = React.useState(false);
  const [editPageError, setEditPageError] = React.useState<string | null>(null);

  if (!id) return null;

  if (!isPrescriber) {
    return (
      <div className="min-h-screen bg-muted/30 px-4 py-8">
        <div className="mx-auto max-w-2xl">
          <Card>
            <CardHeader>
              <CardTitle>Not available</CardTitle>
              <CardDescription>
                Your account is not allowed to edit prescriptions.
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

  const rx: ApiPrescription | undefined = prescriptionQuery.data;
  const items: ApiPrescriptionItem[] = itemsQuery.data ?? [];
  const editable = rx ? EDITABLE_STATUSES.has(rx.status) : false;

  async function handleDraftSave(values: DraftPrescriptionFormValues) {
    if (!rx) return;
    setDraftSubmitting(true);
    setDraftFieldErrors({});
    setDraftPageError(null);
    try {
      const patch: UpdatePrescriptionDraftPatch = {
        prescriptionType: values.prescriptionType,
        recurrenceType: values.recurrenceType,
        clinicalContext: values.clinicalContext.trim()
          ? values.clinicalContext.trim()
          : null,
      };
      await updatePrescriptionDraft(rx.id, patch);
      await queryClient.invalidateQueries({
        queryKey: ["prescriptions", "detail", rx.id],
      });
    } catch (err) {
      const mapped = fieldErrorsFromApiError(err);
      setDraftFieldErrors(mapped);
      setDraftPageError(
        mapped._form ?? (err instanceof PrescriptionsApiError
          ? null
          : pageErrorMessage(err)),
      );
    } finally {
      setDraftSubmitting(false);
    }
  }

  async function handleAddItem(body: AddPrescriptionItemBody) {
    if (!rx) return;
    setItemSubmitting(true);
    setItemFieldErrors({});
    setItemPageError(null);
    try {
      await addPrescriptionItem(rx.id, body);
      await queryClient.invalidateQueries({
        queryKey: ["prescriptions", "items", rx.id],
      });
    } catch (err) {
      const mapped = fieldErrorsFromApiError(err);
      setItemFieldErrors(mapped);
      setItemPageError(
        mapped._form ?? (err instanceof PrescriptionsApiError
          ? null
          : pageErrorMessage(err)),
      );
    } finally {
      setItemSubmitting(false);
    }
  }

  async function handleUpdateItem(body: UpdatePrescriptionItemBody) {
    if (!rx || !editItem) return;
    setEditSubmitting(true);
    setEditPageError(null);
    try {
      await updatePrescriptionItem(rx.id, editItem.id, body);
      setEditItem(null);
      await queryClient.invalidateQueries({
        queryKey: ["prescriptions", "items", rx.id],
      });
    } catch (err) {
      setEditPageError(pageErrorMessage(err));
    } finally {
      setEditSubmitting(false);
    }
  }

  async function handleCancelDraft(reason: string) {
    if (!rx) return;
    setCancelSubmitting(true);
    setCancelError(null);
    try {
      await cancelPrescriptionDraft(rx.id, reason);
      setCancelOpen(false);
      await queryClient.invalidateQueries({
        queryKey: ["prescriptions", "detail", rx.id],
      });
      navigate(`/prescriptions/${rx.id}`, { replace: true });
    } catch (err) {
      setCancelError(pageErrorMessage(err));
    } finally {
      setCancelSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-muted/30 px-4 py-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => navigate(-1)}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back
          </Button>
          {rx ? (
            <Button asChild variant="ghost" size="sm">
              <Link to={`/prescriptions/${rx.id}`}>View read-only</Link>
            </Button>
          ) : null}
        </div>

        {prescriptionQuery.isLoading ? (
          <LoadingPanel label="Loading draft…" />
        ) : prescriptionQuery.isError ? (
          <ErrorPanel
            error={prescriptionQuery.error}
            onRetry={() => prescriptionQuery.refetch()}
          />
        ) : !rx ? (
          <EmptyState
            title="Prescription unavailable"
            description="We couldn't find this prescription in your active workspace."
          />
        ) : (
          <>
            <Card data-testid="draft-status-panel">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle>Draft prescription</CardTitle>
                    <CardDescription>
                      Created {new Date(rx.createdAt).toLocaleDateString()}
                    </CardDescription>
                  </div>
                  <PrescriptionStatusBadge status={rx.status} />
                </div>
              </CardHeader>
              {!editable ? (
                <CardContent>
                  <p className="text-sm text-muted-foreground">
                    This prescription has already moved past the draft stage and
                    can no longer be edited.
                  </p>
                </CardContent>
              ) : null}
            </Card>

            {editable ? (
              <Card>
                <CardHeader>
                  <CardTitle>Prescription details</CardTitle>
                  <CardDescription>
                    Update the type, recurrence, and clinical context.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {draftPageError ? (
                    <div
                      role="alert"
                      className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
                      data-testid="draft-page-error"
                    >
                      {draftPageError}
                    </div>
                  ) : null}
                  <DraftPrescriptionForm
                    mode="edit"
                    actorRole={role}
                    submitting={draftSubmitting}
                    fieldErrors={draftFieldErrors}
                    initialValues={{
                      countryCode: rx.countryCode,
                      patientId: rx.patientId,
                      animalId: rx.animalId ?? "",
                      prescriptionType: rx.prescriptionType,
                      recurrenceType: rx.recurrenceType,
                      clinicalContext: rx.clinicalContext ?? "",
                    }}
                    submitLabel="Save changes"
                    onSubmit={handleDraftSave}
                  />
                </CardContent>
              </Card>
            ) : null}

            <Card data-testid="items-card">
              <CardHeader>
                <CardTitle>Medications</CardTitle>
                <CardDescription>
                  Items added to this draft prescription.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {itemsQuery.isLoading ? (
                  <LoadingPanel label="Loading medications…" />
                ) : itemsQuery.isError ? (
                  <ErrorPanel
                    error={itemsQuery.error}
                    onRetry={() => itemsQuery.refetch()}
                  />
                ) : items.length === 0 ? (
                  <EmptyState
                    title="No medications yet"
                    description="Add at least one medication before validating or signing this prescription."
                  />
                ) : (
                  <Table data-testid="items-table">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Medication</TableHead>
                        <TableHead>Code</TableHead>
                        <TableHead className="text-right">Quantity</TableHead>
                        <TableHead>Unit</TableHead>
                        {editable ? <TableHead className="w-[88px]" /> : null}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {items.map((it) => (
                        <TableRow key={it.id} data-item-id={it.id}>
                          <TableCell className="font-medium">
                            {it.medicationName}
                            {it.instructions ? (
                              <span className="block text-xs text-muted-foreground">
                                {it.instructions}
                              </span>
                            ) : null}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {it.medicationCode ?? "—"}
                            {it.medicationCodeSystem
                              ? ` · ${it.medicationCodeSystem}`
                              : ""}
                          </TableCell>
                          <TableCell className="text-right">
                            {it.prescribedQuantity}
                          </TableCell>
                          <TableCell>{it.unit ?? "—"}</TableCell>
                          {editable ? (
                            <TableCell>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                data-testid={`edit-item-${it.id}`}
                                onClick={() => {
                                  setEditPageError(null);
                                  setEditItem(it);
                                }}
                              >
                                Edit
                              </Button>
                            </TableCell>
                          ) : null}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}

                {editable ? (
                  <div className="rounded-md border bg-card p-4">
                    {itemPageError ? (
                      <div
                        role="alert"
                        className="mb-3 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
                        data-testid="item-page-error"
                      >
                        {itemPageError}
                      </div>
                    ) : null}
                    <AddItemForm
                      countryCode={rx.countryCode}
                      submitting={itemSubmitting}
                      fieldErrors={itemFieldErrors}
                      onSubmit={handleAddItem}
                    />
                  </div>
                ) : null}
              </CardContent>
            </Card>

            {editable ? (
              <Card>
                <CardHeader>
                  <CardTitle>Danger zone</CardTitle>
                  <CardDescription>
                    Cancel this draft if it is no longer relevant. The action
                    cannot be undone.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Button
                    variant="destructive"
                    onClick={() => setCancelOpen(true)}
                    data-testid="open-cancel-modal"
                  >
                    Cancel draft
                  </Button>
                </CardContent>
              </Card>
            ) : null}
          </>
        )}

        {editPageError ? (
          <div
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
            data-testid="edit-item-page-error"
          >
            {editPageError}
          </div>
        ) : null}

        <EditPrescriptionItemDialog
          open={Boolean(editItem)}
          item={editItem}
          submitting={editSubmitting}
          onClose={() => setEditItem(null)}
          onSubmit={handleUpdateItem}
        />

        <CancelDraftModal
          open={cancelOpen}
          submitting={cancelSubmitting}
          errorMessage={cancelError}
          onClose={() => setCancelOpen(false)}
          onConfirm={handleCancelDraft}
        />
      </div>
    </div>
  );
}

export default function PrescriptionDraftEditPage() {
  return (
    <ProtectedRoute allowedRoles={["doctor", "cabinet_owner", "doctor_owner", "veterinarian", "dentist", "midwife", "superadmin"]}>
      <PrescriptionDraftEditPageInner />
    </ProtectedRoute>
  );
}

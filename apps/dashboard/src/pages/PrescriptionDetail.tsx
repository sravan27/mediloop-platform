/**
 * Frontend PR 1 — rewritten read-only prescription detail page.
 *
 * What changed vs. the legacy version
 * ----------------------------------------------------------------------
 * The previous page consumed `fetchPrescriptionByIdApi` which expected
 * the legacy flat row (`medication_name`, `dosage`, `frequency`,
 * `duration`). The current backend returns:
 *
 *   GET /api/prescriptions/:id        → { prescription }
 *   GET /api/prescriptions/:id/items  → { items: PrescriptionItem[] }
 *
 * Each prescription can have N items, and each item may have an
 * associated *active* recurring plan. The page now:
 *
 *   1. Fetches the prescription + its items in parallel via TanStack
 *      Query.
 *   2. Renders an items table.
 *   3. For each item, attempts a thin lookup of the active recurring
 *      plan via `GET /api/prescriptions/:rxId/items/:itemId/recurring-plan`
 *      and shows a small "Recurring plan" strip when one exists.
 *
 * Why fetch the plan per row instead of a bulk list?
 * ----------------------------------------------------------------------
 * - Most prescriptions are one-off — most items will resolve to
 *   `{ plan: null }`, which is a cheap SELECT on a partial unique
 *   index.
 * - It keeps PR 1 narrow: no new bulk listing endpoint on the backend,
 *   no array-shape changes elsewhere.
 * - PR 3 (recurring plans list) will introduce a proper bulk
 *   `?prescriptionId=` query and we can swap this in later without
 *   changing the UI.
 *
 * No write actions are wired in PR 1. The existing "Edit" button stays
 * for doctors and routes to `/prescriptions/:id/edit` for draft edits;
 * a future PR will retire that page in favour of a slot-based editor.
 */

import * as React from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { ArrowLeft, Pencil } from "lucide-react";

import { useAuth } from "@/hooks/auth/useAuth";
import ProtectedRoute from "@/components/routing/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { PrescriptionActionsPanel } from "@/components/prescriptions/PrescriptionActionsPanel";
import { SecuredPrescriptionSection } from "@/components/prescriptions/SecuredPrescriptionSection";
import { PrescriptionStatusBadge } from "@/components/prescriptions/PrescriptionStatusBadge";
import { RecurringPlanBadge } from "@/components/prescriptions/RecurringPlanBadge";
import { RefillSchedulingHintPanel } from "@/components/prescriptions/RefillSchedulingHintPanel";
import { CreateRecurringPlanDialog } from "@/components/prescriptions/CreateRecurringPlanDialog";
import { PrescriptionPaperPanel } from "@/components/prescriptions/PrescriptionPaperPanel";
import {
  createRecurringPlan,
  getActivePlanForItem,
  getPrescription,
  listPrescriptionItems,
  PrescriptionsApiError,
  type ApiPrescription,
  type ApiPrescriptionItem,
  type ApiRecurringPlan,
  type CreateRecurringPlanBody,
} from "@/services/prescriptionsApi";
import { pageErrorMessage } from "@/lib/prescriptions/prescriptionErrorMessages";
import { formatDosageSummaryDisplay } from "@/lib/prescriptions/structuredDosage";

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "PP");
  } catch {
    return iso;
  }
}

const RECURRING_PLAN_RX_STATUSES = new Set([
  "signed",
  "sent_to_patient",
  "sent_to_pharmacy",
  "fulfilled",
  "partially_fulfilled",
]);

const PRESCRIBER_ROLES = new Set(["doctor", "veterinarian", "superadmin"]);

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "PPpp");
  } catch {
    return iso;
  }
}

/**
 * Renders the dosage line for a single item. Avoids the legacy
 * "Dosage / Frequency / Duration" strings — those were free-text in
 * the old schema. The new schema is structured: `prescribed_quantity`,
 * `dose_amount`, `frequency_per_day`, `duration_days`.
 */
function describeDose(item: ApiPrescriptionItem): string {
  return formatDosageSummaryDisplay(item);
}

interface RecurringStripProps {
  rxId: string;
  itemId: string;
  canCreatePlan: boolean;
  onCreatePlan: () => void;
}

/**
 * One-line strip rendered under an item when an active recurring plan
 * exists. Hidden entirely when the lookup returns `{ plan: null }` —
 * the user shouldn't see "no plan" noise for every one-off item.
 *
 * Lookup failures (network, 4xx other than 404) fall through silently:
 * the parent already renders the item; we'd rather skip the strip than
 * blow up the whole page.
 */
function RecurringPlanStrip({
  rxId,
  itemId,
  canCreatePlan,
  onCreatePlan,
}: RecurringStripProps) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["prescriptions", "item", itemId, "active-plan"],
    queryFn: () => getActivePlanForItem(rxId, itemId),
    // The endpoint is cheap and idempotent; cache for a minute so
    // toggling between detail tabs doesn't refetch.
    staleTime: 60_000,
    retry: false,
  });

  if (isLoading) {
    return (
      <p className="text-xs text-muted-foreground">Checking recurring plan…</p>
    );
  }
  if (isError) return null;

  const plan = data?.plan ?? null;
  const schedulingHint = data?.schedulingHint;

  if (!plan) {
    if (!canCreatePlan) return null;
    return (
      <div className="mt-2 space-y-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          data-testid={`create-recurring-plan-${itemId}`}
          onClick={onCreatePlan}
        >
          Start recurring plan
        </Button>
      </div>
    );
  }

  return (
    <div className="mt-2 space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <RecurringPlanBadge status={plan.status} />
        <span>
          {plan.refillsUsed} of {plan.totalAllowedRefills} refills used
        </span>
        {plan.nextEligibleRefillDate ? (
          <span>· Next eligible: {formatDate(plan.nextEligibleRefillDate)}</span>
        ) : null}
      </div>
      <RefillSchedulingHintPanel hint={schedulingHint} compact />
    </div>
  );
}

export interface PrescriptionDetailInnerProps {
  /** When true, omits page chrome — used inside patient shell layout. */
  embedded?: boolean;
}

export function PrescriptionDetailInner({
  embedded = false,
}: PrescriptionDetailInnerProps) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { profile } = useAuth();
  const role = (profile?.role ?? "").toLowerCase();

  const canEdit = PRESCRIBER_ROLES.has(role);
  const canManageRecurring = canEdit;

  const prescriptionQuery = useQuery({
    queryKey: ["prescriptions", "detail", id],
    queryFn: () => getPrescription(id!),
    enabled: Boolean(id),
  });

  const itemsQuery = useQuery({
    queryKey: ["prescriptions", "items", id],
    queryFn: () => listPrescriptionItems(id!),
    enabled: Boolean(id) && prescriptionQuery.isSuccess,
    // Items are added on the edit page — refetch on open so stale cache cannot hide new lines.
    refetchOnMount: "always",
  });

  const [recurringItem, setRecurringItem] = React.useState<
    ApiPrescriptionItem | null
  >(null);
  const [recurringSubmitting, setRecurringSubmitting] = React.useState(false);
  const [recurringError, setRecurringError] = React.useState<string | null>(
    null,
  );

  const rx = prescriptionQuery.data;
  const canCreateRecurringForRx = Boolean(
    rx && canManageRecurring && RECURRING_PLAN_RX_STATUSES.has(rx.status),
  );
  const canViewPaperPrescription = Boolean(
    rx &&
      itemsQuery.data &&
      itemsQuery.data.length > 0 &&
      (role === "superadmin" ||
        (canEdit && rx.prescriberUserId === profile?.id)),
  );

  async function handleCreateRecurringPlan(body: CreateRecurringPlanBody) {
    if (!id || !recurringItem) return;
    setRecurringSubmitting(true);
    setRecurringError(null);
    try {
      await createRecurringPlan(id, recurringItem.id, body);
      setRecurringItem(null);
      await queryClient.invalidateQueries({
        queryKey: ["prescriptions", "item", recurringItem.id, "active-plan"],
      });
    } catch (err) {
      setRecurringError(
        err instanceof PrescriptionsApiError
          ? err.message
          : pageErrorMessage(err),
      );
    } finally {
      setRecurringSubmitting(false);
    }
  }

  if (!id) return null;

  const toolbar = !embedded ? (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="outline" size="sm" onClick={() => navigate(-1)}>
        <ArrowLeft className="mr-2 h-4 w-4" />
        Back
      </Button>
      {canEdit &&
          (prescriptionQuery.data?.status === "draft" ||
            prescriptionQuery.data?.status === "clinically_validated")
        ? (
          <Button
            size="sm"
            onClick={() => navigate(`/prescriptions/${id}/edit`)}
            data-testid="cta-edit-draft"
          >
            <Pencil className="mr-2 h-4 w-4" />
            Edit draft
          </Button>
        )
        : null}
    </div>
  ) : null;

  const content = (
    <>
      {toolbar}

        {prescriptionQuery.isLoading ? (
          <LoadingPanel label="Loading prescription…" />
        ) : prescriptionQuery.isError ? (
          <ErrorPanel
            error={prescriptionQuery.error}
            onRetry={() => prescriptionQuery.refetch()}
          />
        ) : !prescriptionQuery.data ? (
          <EmptyState
            title="Prescription not found"
            description="It may have been cancelled or it belongs to a different workspace."
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate("/prescriptions")}
              >
                Back to prescriptions
              </Button>
            }
          />
        ) : (
          <>
            <PrescriptionActionsPanel
              prescription={prescriptionQuery.data}
              role={profile?.role}
              userId={profile?.id}
              onMutated={() => {
                void prescriptionQuery.refetch();
              }}
            />
            <SecuredPrescriptionSection
              prescription={prescriptionQuery.data}
              role={profile?.role}
              userId={profile?.id}
              onPrescriptionUpdated={() => {
                void prescriptionQuery.refetch();
              }}
            />
            <PrescriptionPaperPanel
              prescription={prescriptionQuery.data}
              items={itemsQuery.data ?? []}
              profile={profile}
              visible={canViewPaperPrescription}
            />
            <PrescriptionDetailBody
              prescription={prescriptionQuery.data}
              items={itemsQuery.data ?? null}
              itemsLoading={itemsQuery.isLoading}
              itemsError={itemsQuery.error}
              onRefetchItems={() => itemsQuery.refetch()}
              canCreateRecurringPlan={canCreateRecurringForRx}
              onStartRecurringPlan={(item) => {
                setRecurringError(null);
                setRecurringItem(item);
              }}
            />

            {recurringError ? (
              <div
                role="alert"
                className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
                data-testid="recurring-plan-page-error"
              >
                {recurringError}
              </div>
            ) : null}

            <CreateRecurringPlanDialog
              open={Boolean(recurringItem)}
              prescriptionId={id}
              item={recurringItem}
              submitting={recurringSubmitting}
              onClose={() => setRecurringItem(null)}
              onSubmit={handleCreateRecurringPlan}
            />
          </>
        )}
    </>
  );

  if (embedded) {
    return <div className="mx-auto max-w-3xl space-y-6">{content}</div>;
  }

  return (
    <div className="min-h-screen bg-muted/30 px-4 py-8">
      <div className="mx-auto max-w-3xl space-y-6">{content}</div>
    </div>
  );
}

interface PrescriptionDetailBodyProps {
  prescription: ApiPrescription;
  items: ApiPrescriptionItem[] | null;
  itemsLoading: boolean;
  itemsError: unknown;
  onRefetchItems: () => void;
  canCreateRecurringPlan: boolean;
  onStartRecurringPlan: (item: ApiPrescriptionItem) => void;
}

function PrescriptionDetailBody({
  prescription,
  items,
  itemsLoading,
  itemsError,
  onRefetchItems,
  canCreateRecurringPlan,
  onStartRecurringPlan,
}: PrescriptionDetailBodyProps) {
  const navigate = useNavigate();
  const isDraftLike =
    prescription.status === "draft" ||
    prescription.status === "clinically_validated";

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <CardTitle className="text-xl">Prescription</CardTitle>
              <p className="text-sm text-muted-foreground">
                Issued {formatDateTime(prescription.signedAt ?? prescription.createdAt)}
              </p>
            </div>
            <PrescriptionStatusBadge status={prescription.status} />
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2">
            <KV label="Patient">
              <Link
                to={`/dashboard?section=patients&patientId=${prescription.patientId}`}
                className="text-sm text-primary hover:underline"
              >
                {prescription.patientDisplayName?.trim() ||
                  "Patient name unavailable"}
              </Link>
            </KV>
            <KV label="Prescriber">
              <span className="text-sm">
                {prescription.prescriberDisplayName?.trim() ||
                  "Prescriber name unavailable"}
              </span>
            </KV>
            <KV label="Type" capitalize>
              {prescription.prescriptionType.replace("_", " ")}
            </KV>
            <KV label="Recurrence" capitalize>
              {prescription.recurrenceType === "recurring"
                ? "Recurring"
                : "One-off"}
            </KV>
            {prescription.clinicalContext ? (
              <KV label="Clinical context" full>
                <span className="whitespace-pre-wrap">
                  {prescription.clinicalContext}
                </span>
              </KV>
            ) : null}
            <KV label="Expires">{formatDate(prescription.expiresAt)}</KV>
            <KV label="Signed">{formatDateTime(prescription.signedAt)}</KV>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Items</CardTitle>
        </CardHeader>
        <CardContent>
          {itemsLoading ? (
            <LoadingPanel label="Loading items…" />
          ) : itemsError ? (
            <ErrorPanel error={itemsError} onRetry={onRefetchItems} />
          ) : !items || items.length === 0 ? (
            <EmptyState
              title="No medications on this prescription"
              description={
                isDraftLike
                  ? "Medication lines are added on the draft editor (medication code, name, quantity, dosage). Clinical context above is separate and does not create items."
                  : "This prescription has no medication lines on file."
              }
              action={
                isDraftLike ? (
                  <Button
                    size="sm"
                    onClick={() =>
                      navigate(`/prescriptions/${prescription.id}/edit`)}
                    data-testid="cta-add-medications-edit"
                  >
                    <Pencil className="mr-2 h-4 w-4" />
                    Add medications (edit draft)
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Medication</TableHead>
                  <TableHead>Dose</TableHead>
                  <TableHead>Quantity</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.id} data-item-id={item.id}>
                    <TableCell>
                      <div className="font-medium">{item.medicationName}</div>
                      {item.activeSubstance ? (
                        <div className="text-xs text-muted-foreground">
                          {item.activeSubstance}
                        </div>
                      ) : null}
                      {item.instructions ? (
                        <div className="mt-1 text-xs text-muted-foreground whitespace-pre-wrap">
                          {item.instructions}
                        </div>
                      ) : null}
                      <RecurringPlanStrip
                        rxId={prescription.id}
                        itemId={item.id}
                        canCreatePlan={canCreateRecurringPlan}
                        onCreatePlan={() => onStartRecurringPlan(item)}
                      />
                    </TableCell>
                    <TableCell className="align-top text-sm">
                      {describeDose(item)}
                    </TableCell>
                    <TableCell className="align-top text-sm">
                      {item.prescribedQuantity}
                      {item.unit ? ` ${item.unit}` : ""}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </>
  );
}

function KV({
  label,
  children,
  full,
  capitalize,
}: {
  label: string;
  children: React.ReactNode;
  full?: boolean;
  capitalize?: boolean;
}) {
  return (
    <div className={full ? "sm:col-span-2" : undefined}>
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p
        className={
          "mt-1 text-sm" + (capitalize ? " capitalize" : "")
        }
      >
        {children}
      </p>
    </div>
  );
}

const PrescriptionDetail = () => (
  <ProtectedRoute
    allowedRoles={[
      "patient",
      "doctor",
      "cabinet_owner",
      "doctor_owner",
      "veterinarian",
      "pharmacist",
      "pharmacy_owner",
      "superadmin",
    ]}
  >
    <PrescriptionDetailInner />
  </ProtectedRoute>
);

export default PrescriptionDetail;

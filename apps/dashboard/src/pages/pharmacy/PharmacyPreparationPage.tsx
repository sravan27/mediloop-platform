/**
 * Frontend PR 2 — read-only pharmacy preparation snapshot.
 *
 *   GET /api/pharmacy/prescriptions/:inboxId/preparation
 *
 * Renders the per-line availability table the pharmacist uses to
 * decide what they can fulfil. Strictly read-only:
 *
 *   - no "Assemble order" CTA
 *   - no "Start preparation" CTA
 *   - no quantity override controls
 *   - no patient-substitution prompts
 *
 * The backend only returns this snapshot once the inbox row has been
 * transitioned to `preparing` (POST start-preparation). If the inbox
 * is still `received` / `accepted`, the backend responds with a 4xx
 * carrying `code = "inbox_not_in_preparation"` and we render a clean
 * empty state telling the user the snapshot isn't available yet.
 */

import * as React from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { ArrowLeft } from "lucide-react";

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

import { AvailabilityBadge } from "@/components/prescriptions/AvailabilityBadge";
import { EmptyState } from "@/components/prescriptions/EmptyState";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import { PharmacyInboxStatusBadge } from "@/components/prescriptions/PharmacyInboxStatusBadge";
import {
  getPreparationSnapshot,
  type ApiPreparationItemAvailability,
} from "@/services/pharmacyApi";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "PP p");
  } catch {
    return iso;
  }
}

function PreparationPageInner() {
  const { inboxId } = useParams<{ inboxId: string }>();
  const navigate = useNavigate();

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["pharmacy", "preparation", inboxId],
    queryFn: () => getPreparationSnapshot(inboxId!),
    enabled: Boolean(inboxId),
    retry: false,
  });

  if (!inboxId) return null;

  return (
    <div className="min-h-screen bg-muted/30 px-4 py-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/pharmacy/prescriptions")}
          >
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to inbox
          </Button>
        </div>

        {isLoading ? (
          <LoadingPanel label="Loading preparation snapshot…" />
        ) : isError ? (
          // Friendly empty-state for the "snapshot doesn't exist yet"
          // case (inbox row still in `received` / `accepted`).
          error instanceof PrescriptionsApiError &&
          error.code === "inbox_not_in_preparation" ? (
            <EmptyState
              title="Preparation hasn't started yet"
              description="This inbox item is still waiting to be moved into preparation by the pharmacist. The snapshot will appear here once started."
            />
          ) : (
            <ErrorPanel error={error} onRetry={() => refetch()} />
          )
        ) : !data ? null : (
          <PreparationBody data={data} formatDate={formatDate} />
        )}
      </div>
    </div>
  );
}

function PreparationBody({
  data,
  formatDate,
}: {
  data: Awaited<ReturnType<typeof getPreparationSnapshot>>;
  formatDate: (iso: string | null | undefined) => string;
}) {
  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <CardTitle className="text-xl">Preparation snapshot</CardTitle>
              <p className="text-sm text-muted-foreground">
                Started {formatDate(data.preparationStartedAt)}
              </p>
            </div>
            <PharmacyInboxStatusBadge status={data.inbox.status} />
          </div>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                Overall status
              </dt>
              <dd className="text-sm font-medium capitalize">
                {data.overallStatus.replace(/_/g, " ")}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                Prescription type
              </dt>
              <dd className="text-sm font-medium capitalize">
                {data.prescription.prescriptionType.replace(/_/g, " ")}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                Prescriber type
              </dt>
              <dd className="text-sm font-medium capitalize">
                {data.prescription.prescriberType}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                Patient
              </dt>
              <dd className="font-mono text-xs">
                {data.prescription.patientId}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Items</CardTitle>
        </CardHeader>
        <CardContent>
          {data.items.length === 0 ? (
            <EmptyState
              title="No items on this prescription"
              description="The snapshot returned no line items — this typically only happens for malformed test data."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Medication</TableHead>
                  <TableHead>Prescribed</TableHead>
                  <TableHead>Availability</TableHead>
                  <TableHead>Restock</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((item: ApiPreparationItemAvailability) => (
                  <TableRow
                    key={item.prescriptionItemId}
                    data-item-id={item.prescriptionItemId}
                  >
                    <TableCell>
                      <div className="font-medium">{item.medicationName}</div>
                      <div className="text-xs font-mono text-muted-foreground">
                        {item.medicationCodeSystem}: {item.medicationCode}
                      </div>
                    </TableCell>
                    <TableCell className="align-top text-sm">
                      {item.prescribedQuantity}
                    </TableCell>
                    <TableCell className="align-top">
                      <div className="flex flex-wrap gap-1">
                        {/* Primary tag first, then orthogonal flags. */}
                        <AvailabilityBadge tag={item.primaryTag} />
                        {item.tags
                          .filter((t) => t !== item.primaryTag)
                          .map((t) => (
                            <AvailabilityBadge key={t} tag={t} />
                          ))}
                      </div>
                      {item.exactStock ? (
                        <div className="mt-1 text-xs text-muted-foreground">
                          On hand: {item.exactStock.quantityAvailable}
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell className="align-top text-xs text-muted-foreground">
                      {item.expectedRestockDate
                        ? formatDate(item.expectedRestockDate)
                        : "—"}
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

const PharmacyPreparationPage = () => (
  <ProtectedRoute
    allowedRoles={["pharmacist", "pharmacy_owner", "superadmin"]}
  >
    <PreparationPageInner />
  </ProtectedRoute>
);

export default PharmacyPreparationPage;

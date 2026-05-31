/**
 * Frontend PR 2 + PR 6 — pharmacy inbox list with operational actions.
 *
 * Backed by `GET /api/pharmacy/prescriptions` (tenant-scoped). The
 * existing `/pharmacy/prescriptions` redirect in `AppRoutes` is
 * replaced by this page, mounted inside the authenticated shell so
 * the sidebar / workspace switcher stay visible.
 *
 * PR 6 layers in per-row write actions:
 *   - received  → Accept / Reject
 *   - accepted  → Open preparation (the preparation page owns the
 *                 "Start preparation" CTA)
 *   - preparing → Open preparation
 *   - ready     → Open preparation
 *
 * Heavier write actions (assemble basket, lock for payment) live on
 * the preparation page so the inbox stays scannable.
 */

import * as React from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, keepPreviousData, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";

import ProtectedRoute from "@/components/routing/ProtectedRoute";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { PharmacyInboxStatusBadge } from "@/components/prescriptions/PharmacyInboxStatusBadge";
import { PharmacyInboxRowActions } from "@/components/prescriptions/PharmacyInboxRowActions";
import { PharmacyDoctorAttestationBadge } from "@/components/prescriptions/PharmacyDoctorAttestationBadge";
import { PharmacyOrderKindBadge } from "@/components/prescriptions/PharmacyOrderKindBadge";
import {
  formatPharmacyPatientReference,
  pharmacyInboxNextAction,
} from "@/lib/pharmacy/pharmacyQueueDisplay";
import {
  listPharmacyInbox,
  type ApiPharmacyInboxItem,
  type PharmacyInboxStatus,
} from "@/services/pharmacyApi";

const PAGE_LIMIT = 50;

const STATUS_OPTIONS: {
  value: PharmacyInboxStatus | "all";
  label: string;
}[] = [
  { value: "all", label: "All" },
  { value: "received", label: "Received" },
  { value: "accepted", label: "Accepted" },
  { value: "preparing", label: "Preparing" },
  { value: "ready", label: "Ready" },
  { value: "dispensed", label: "Dispensed" },
  { value: "rejected", label: "Rejected" },
  { value: "cancelled", label: "Cancelled" },
];

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "PP p");
  } catch {
    return iso;
  }
}

function PharmacyInboxListInner() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const statusParam = searchParams.get("status") ?? "all";
  const status: PharmacyInboxStatus | "all" =
    STATUS_OPTIONS.some((o) => o.value === statusParam)
      ? (statusParam as PharmacyInboxStatus | "all")
      : "all";

  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: ["pharmacy", "inbox", status],
    queryFn: () =>
      listPharmacyInbox({
        limit: PAGE_LIMIT,
        status: status === "all" ? undefined : status,
      }),
    placeholderData: keepPreviousData,
  });

  const items: ApiPharmacyInboxItem[] = data?.items ?? [];

  const onChangeStatus = (next: PharmacyInboxStatus | "all") => {
    const params = new URLSearchParams(searchParams);
    if (next === "all") params.delete("status");
    else params.set("status", next);
    setSearchParams(params, { replace: true });
  };

  const invalidateInbox = React.useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["pharmacy", "inbox"] });
  }, [queryClient]);

  return (
    <div className="min-h-screen bg-muted/30 px-4 py-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">Pharmacy inbox</h1>
            <p className="text-sm text-muted-foreground">
              Prescriptions routed to this pharmacy. Accept or reject from
              this screen; basket assembly and payment lock live inside
              the preparation view.
            </p>
          </div>
          <Select
            value={status}
            onValueChange={(v) =>
              onChangeStatus(v as PharmacyInboxStatus | "all")
            }
          >
            <SelectTrigger className="w-40">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              {status === "all"
                ? "All inbox items"
                : `Status: ${status}`}
              {isFetching ? (
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  refreshing…
                </span>
              ) : null}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <LoadingPanel label="Loading inbox…" />
            ) : isError ? (
              <ErrorPanel error={error} onRetry={() => refetch()} />
            ) : items.length === 0 ? (
              <EmptyState
                title="No inbox items"
                description={
                  status === "all"
                    ? "Prescriptions routed to this pharmacy will appear here."
                    : `No inbox items match the "${status}" filter.`
                }
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Type</TableHead>
                    <TableHead>Patient</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Doctor approval</TableHead>
                    <TableHead>Next step</TableHead>
                    <TableHead>Routed</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((row) => (
                    <TableRow key={row.id} data-inbox-id={row.id}>
                      <TableCell>
                        <PharmacyOrderKindBadge
                          refillRequestId={row.refillRequestId}
                        />
                      </TableCell>
                      <TableCell className="text-sm">
                        {formatPharmacyPatientReference(
                          row.patientId,
                          row.patientDisplayName,
                        )}
                      </TableCell>
                      <TableCell>
                        <PharmacyInboxStatusBadge status={row.status} />
                      </TableCell>
                      <TableCell>
                        <PharmacyDoctorAttestationBadge
                          summary={row.uploadTrustSummary}
                        />
                      </TableCell>
                      <TableCell className="max-w-[200px] text-xs text-muted-foreground">
                        {
                          pharmacyInboxNextAction(
                            row.status,
                            Boolean(row.refillRequestId),
                          ).label
                        }
                      </TableCell>
                      <TableCell className="text-sm">
                        {formatDate(row.createdAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <PharmacyInboxRowActions
                          inbox={row}
                          onMutated={invalidateInbox}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

const PharmacyInboxListPage = () => (
  <ProtectedRoute
    allowedRoles={["pharmacist", "pharmacy_owner", "superadmin"]}
  >
    <PharmacyInboxListInner />
  </ProtectedRoute>
);

export default PharmacyInboxListPage;

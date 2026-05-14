/**
 * Frontend PR 2 — pharmacy inbox list.
 *
 * Backed by `GET /api/pharmacy/prescriptions` (tenant-scoped). The
 * existing `/pharmacy/prescriptions` redirect in `AppRoutes` is
 * replaced by this page, mounted inside the authenticated shell so
 * the sidebar / workspace switcher stay visible.
 *
 * Read-only — no accept / reject / start-preparation actions in PR 2.
 * The "Open preparation" link routes to the new
 * `/pharmacy/prescriptions/:inboxId/preparation` page.
 */

import * as React from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { format } from "date-fns";

import ProtectedRoute from "@/components/routing/ProtectedRoute";
import { Button } from "@/components/ui/button";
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
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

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

  return (
    <div className="min-h-screen bg-muted/30 px-4 py-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">Pharmacy inbox</h1>
            <p className="text-sm text-muted-foreground">
              Prescriptions routed to this pharmacy. Read-only view —
              accept / reject and assembly actions are not part of
              this release.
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
                    <TableHead>Inbox ID</TableHead>
                    <TableHead>Patient</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Routed</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((row) => {
                    const canOpenPreparation =
                      row.status === "preparing" || row.status === "ready";
                    return (
                      <TableRow key={row.id} data-inbox-id={row.id}>
                        <TableCell className="font-mono text-xs">
                          {row.id.slice(0, 8)}…
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {row.patientId ? `${row.patientId.slice(0, 8)}…` : "—"}
                        </TableCell>
                        <TableCell>
                          <PharmacyInboxStatusBadge status={row.status} />
                        </TableCell>
                        <TableCell className="text-sm">
                          {formatDate(row.createdAt)}
                        </TableCell>
                        <TableCell className="text-right">
                          {canOpenPreparation ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                navigate(
                                  `/pharmacy/prescriptions/${row.id}/preparation`,
                                )
                              }
                            >
                              View preparation
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              —
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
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

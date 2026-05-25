/**
 * Frontend PR 1 — doctor-side read-only prescription list.
 *
 * Renders the actor-scoped page from `GET /api/prescriptions`. The
 * backend already takes care of multi-tenancy and visibility:
 *
 *   - the actor is built from the JWT + active workspace headers
 *   - prescribers see prescriptions where `professional_tenant_id`
 *     matches the active tenant
 *   - the server enforces the status filter + cursor parsing
 *
 * So this component is intentionally dumb:
 *   1. Read `status` from the URL query string (so links from other
 *      surfaces can deep-link into "signed only", etc.).
 *   2. Keep a small `cursor` stack in component state so the user can
 *      page forward and pop back without round-trips.
 *   3. Defer all loading / empty / error chrome to the shared
 *      primitives.
 *
 * Wiring note: this page is rendered directly at `/prescriptions` by
 * `AppRoutes`. Legacy `/dashboard?section=prescriptions` redirects to
 * this list via `DoctorPrescriptionsView`.
 */

import * as React from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { format } from "date-fns";
import { ArrowLeft, ArrowRight, Plus } from "lucide-react";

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
import { PrescriptionStatusBadge } from "@/components/prescriptions/PrescriptionStatusBadge";
import {
  listPrescriptions,
  type ApiPrescription,
  type PrescriptionStatus,
} from "@/services/prescriptionsApi";

const PAGE_LIMIT = 25;

const STATUS_OPTIONS: { value: PrescriptionStatus | "all"; label: string }[] = [
  { value: "all", label: "All statuses" },
  { value: "draft", label: "Draft" },
  { value: "signed", label: "Signed" },
  { value: "active", label: "Active" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
  { value: "expired", label: "Expired" },
  { value: "superseded", label: "Superseded" },
];

function formatIssued(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "PP");
  } catch {
    return iso;
  }
}

function PrescriptionsListInner() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const statusParam = searchParams.get("status") ?? "all";
  const status: PrescriptionStatus | "all" =
    STATUS_OPTIONS.some((o) => o.value === statusParam)
      ? (statusParam as PrescriptionStatus | "all")
      : "all";

  // Cursor stack lets us page forward and pop back. The first page is
  // `null` (no cursor); each `Next` push appends the returned
  // `nextCursor` to the stack. Reset the stack on status change.
  const [cursorStack, setCursorStack] = React.useState<(string | null)[]>([
    null,
  ]);
  const currentCursor = cursorStack[cursorStack.length - 1] ?? null;

  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: ["prescriptions", "list", status, currentCursor],
    queryFn: () =>
      listPrescriptions({
        limit: PAGE_LIMIT,
        cursor: currentCursor,
        status: status === "all" ? undefined : status,
      }),
    placeholderData: keepPreviousData,
  });

  const onChangeStatus = (next: PrescriptionStatus | "all") => {
    const params = new URLSearchParams(searchParams);
    if (next === "all") params.delete("status");
    else params.set("status", next);
    setSearchParams(params, { replace: true });
    setCursorStack([null]);
  };

  const onNext = () => {
    if (data?.nextCursor) {
      setCursorStack((prev) => [...prev, data.nextCursor]);
    }
  };
  const onPrev = () => {
    setCursorStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
  };

  const items: ApiPrescription[] = data?.items ?? [];
  const pageIndex = cursorStack.length - 1;

  return (
    <div className="min-h-screen bg-muted/30 px-4 py-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">Prescriptions</h1>
            <p className="text-sm text-muted-foreground">
              Create, review, and manage prescriptions in this workspace.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={status}
              onValueChange={(v) =>
                onChangeStatus(v as PrescriptionStatus | "all")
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
            <Button
              size="sm"
              onClick={() => navigate("/prescriptions/new")}
              data-testid="cta-new-prescription"
            >
              <Plus className="mr-2 h-4 w-4" />
              New
            </Button>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              {status === "all" ? "All prescriptions" : `Status: ${status}`}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <LoadingPanel label="Loading prescriptions…" />
            ) : isError ? (
              <ErrorPanel error={error} onRetry={() => refetch()} />
            ) : items.length === 0 ? (
              <EmptyState
                title="No prescriptions yet"
                description={
                  status === "all"
                    ? "Prescriptions you issue in this workspace will appear here."
                    : `No prescriptions match the "${status}" filter.`
                }
                action={
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => navigate("/prescriptions/new")}
                    data-testid="cta-new-prescription-empty"
                  >
                    <Plus className="mr-2 h-4 w-4" />
                    Create a prescription
                  </Button>
                }
              />
            ) : (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Patient</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Issued</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((rx) => (
                      <TableRow
                        key={rx.id}
                        data-prescription-id={rx.id}
                        className="cursor-pointer"
                        onClick={() => navigate(`/prescriptions/${rx.id}`)}
                      >
                        <TableCell className="font-medium">
                          {/* PR 1 keeps it minimal — patient name resolution
                              is wired in PR 2 (it needs a separate /api
                              fetch). For now show the patient id; the
                              detail page renders the full record. */}
                          <span className="text-sm">
                            {rx.patientDisplayName?.trim() ||
                              "Patient name unavailable"}
                          </span>
                        </TableCell>
                        <TableCell className="capitalize">
                          {rx.recurrenceType === "recurring"
                            ? "Recurring"
                            : "One-off"}
                        </TableCell>
                        <TableCell>
                          <PrescriptionStatusBadge status={rx.status} />
                        </TableCell>
                        <TableCell>
                          {formatIssued(rx.signedAt ?? rx.createdAt)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Link
                            to={`/prescriptions/${rx.id}`}
                            className="text-sm text-primary hover:underline"
                            onClick={(e) => e.stopPropagation()}
                          >
                            Open
                          </Link>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>

                <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
                  <span>
                    Page {pageIndex + 1}
                    {isFetching ? " (refreshing…)" : ""}
                  </span>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={onPrev}
                      disabled={pageIndex === 0}
                    >
                      <ArrowLeft className="mr-2 h-3 w-3" />
                      Previous
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={onNext}
                      disabled={!data?.nextCursor}
                    >
                      Next
                      <ArrowRight className="ml-2 h-3 w-3" />
                    </Button>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

const PrescriptionsListPage = () => (
  <ProtectedRoute
    allowedRoles={[
      "doctor",
      "cabinet_owner",
      "doctor_owner",
      "veterinarian",
      "superadmin",
    ]}
  >
    <PrescriptionsListInner />
  </ProtectedRoute>
);

export default PrescriptionsListPage;

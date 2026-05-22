/**
 * Frontend PR 3 — read-only recurring-plan list.
 *
 * Mounts at `/recurring-prescriptions`. The backend's
 * `GET /api/recurring-plans` is role-aware:
 *
 *   - patient → plans where they are the subject
 *   - doctor / vet → plans in the active prescribing tenant
 *   - superadmin → requires `?patientId=...` (kept out of this page)
 *
 * So this component is intentionally dumb: it asks for the list, lets
 * the user filter by status, and links each row into the adherence
 * detail page. All copy goes through `adherenceCopy.ts`.
 *
 * Patient view vs. prescriber view differ only in the page heading
 * + the "open plan" target — the table itself is identical because
 * the wire shape is identical.
 */

import * as React from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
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
import { RecurringPlanBadge } from "@/components/prescriptions/RecurringPlanBadge";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/auth/useAuth";
import {
  listRecurringPlans,
  type ApiRecurringPlan,
  type RecurringPlanStatus,
} from "@/services/recurringApi";

const PAGE_LIMIT = 50;

const STATUS_OPTIONS: { value: RecurringPlanStatus | "all"; label: string }[] =
  [
    { value: "all", label: "All statuses" },
    { value: "active", label: "Active" },
    { value: "paused", label: "Paused" },
    { value: "ended", label: "Ended" },
    { value: "cancelled", label: "Cancelled" },
  ];

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "PP");
  } catch {
    return iso;
  }
}

interface RoleAwareCopy {
  heading: string;
  subheading: string;
  emptyTitle: string;
  emptyDescription: string;
}

function copyForRole(role: string | undefined): RoleAwareCopy {
  const r = (role ?? "").toLowerCase();
  if (r === "patient") {
    return {
      heading: "Your recurring prescriptions",
      subheading:
        "These plans renew on a schedule so you don't have to ask each cycle.",
      emptyTitle: "No recurring prescriptions yet",
      emptyDescription:
        "When a prescriber sets up a recurring plan for you, it will appear here.",
    };
  }
  return {
    heading: "Recurring prescriptions",
    subheading:
      "Plans you've set up in this workspace. Open a plan to see refill and adherence detail.",
    emptyTitle: "No recurring plans in this workspace",
    emptyDescription:
      "Create a recurring plan from any signed prescription item to renew on a fixed cycle.",
  };
}

function RecurringPlansListInner() {
  const navigate = useNavigate();
  const { userRole } = useAuth();
  const role = (userRole ?? "").toLowerCase();
  const copy = copyForRole(role);
  const [searchParams, setSearchParams] = useSearchParams();

  const statusParam = searchParams.get("status") ?? "all";
  const status: RecurringPlanStatus | "all" =
    STATUS_OPTIONS.some((o) => o.value === statusParam)
      ? (statusParam as RecurringPlanStatus | "all")
      : "all";

  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: ["recurring-plans", "list", role, status],
    queryFn: () =>
      listRecurringPlans({
        limit: PAGE_LIMIT,
        status: status === "all" ? undefined : status,
      }),
    placeholderData: keepPreviousData,
  });

  const onChangeStatus = (next: RecurringPlanStatus | "all") => {
    const params = new URLSearchParams(searchParams);
    if (next === "all") params.delete("status");
    else params.set("status", next);
    setSearchParams(params, { replace: true });
  };

  const plans: ApiRecurringPlan[] = data ?? [];

  return (
    <div className="min-h-screen bg-muted/30 px-4 py-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">{copy.heading}</h1>
            <p className="text-sm text-muted-foreground">{copy.subheading}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={status}
              onValueChange={(v) =>
                onChangeStatus(v as RecurringPlanStatus | "all")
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
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              {status === "all" ? "All plans" : `Status: ${status}`}
              {isFetching && !isLoading ? (
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  refreshing…
                </span>
              ) : null}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <LoadingPanel label="Loading recurring plans…" />
            ) : isError ? (
              <ErrorPanel error={error} onRetry={() => refetch()} />
            ) : plans.length === 0 ? (
              <EmptyState
                title={copy.emptyTitle}
                description={copy.emptyDescription}
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Plan</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Refills used</TableHead>
                    <TableHead>Secured refill</TableHead>
                    <TableHead>Next eligible refill</TableHead>
                    <TableHead>Reminder</TableHead>
                    <TableHead>Last reminder</TableHead>
                    <TableHead className="text-right">Open</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {plans.map((plan) => (
                    <TableRow
                      key={plan.id}
                      data-recurring-plan-id={plan.id}
                      className="cursor-pointer"
                      onClick={() => navigate(`/adherence/${plan.id}`)}
                    >
                      <TableCell className="font-medium">
                        <div className="flex flex-col">
                          <span className="font-mono text-xs text-muted-foreground">
                            {plan.id.slice(0, 8)}…
                          </span>
                          <span className="text-xs text-muted-foreground">
                            cycle: {plan.cycleType}
                            {plan.cycleDays != null
                              ? ` · ${plan.cycleDays} day(s)`
                              : ""}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <RecurringPlanBadge status={plan.status} />
                      </TableCell>
                      <TableCell>
                        <span className="font-mono text-sm">
                          {plan.refillsUsed} / {plan.totalAllowedRefills}
                        </span>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {plan.securedRefillMode === "off"
                          ? "Off"
                          : plan.securedRefillMode === "required"
                          ? "Required"
                          : "Inherit"}
                      </TableCell>
                      <TableCell>
                        {formatDate(plan.nextEligibleRefillDate)}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {plan.reminderVisibility?.reminderDueSoon ? (
                            <Badge variant="secondary">Due soon</Badge>
                          ) : null}
                          {plan.reminderVisibility?.manualReviewRequired ? (
                            <Badge variant="outline">Manual review</Badge>
                          ) : null}
                          {!plan.reminderVisibility?.reminderDueSoon &&
                          !plan.reminderVisibility?.manualReviewRequired ? (
                            <span className="text-xs text-muted-foreground">
                              —
                            </span>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDate(
                          plan.reminderVisibility?.lastReminderSentAt ??
                            plan.lastReminderSentAt,
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Link
                          to={`/adherence/${plan.id}`}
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
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

const RecurringPlansListPage = () => (
  <ProtectedRoute
    allowedRoles={[
      "patient",
      "doctor",
      "doctor_owner",
      "cabinet_owner",
      "veterinarian",
      "superadmin",
    ]}
  >
    <RecurringPlansListInner />
  </ProtectedRoute>
);

export default RecurringPlansListPage;

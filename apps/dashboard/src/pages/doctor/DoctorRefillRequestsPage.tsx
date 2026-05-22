/**
 * Doctor refill review queue — /doctor/refill-requests
 */

import * as React from "react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";

import ProtectedRoute from "@/components/routing/ProtectedRoute";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import { RefillReviewQueuePanel } from "@/components/doctor/refill/RefillReviewQueuePanel";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  listRefillReviewQueue,
  type RefillReviewUrgency,
} from "@/services/refillReviewApi";
import type { RefillTriggeredBy } from "@/services/recurringApi";

function DoctorRefillRequestsInner() {
  const [urgency, setUrgency] = React.useState<RefillReviewUrgency | "all">(
    "all",
  );
  const [triggeredBy, setTriggeredBy] = React.useState<
    RefillTriggeredBy | "all"
  >("all");
  const [manualOnly, setManualOnly] = React.useState(false);
  const [followUpOnly, setFollowUpOnly] = React.useState(false);
  const [pendingOnly, setPendingOnly] = React.useState(false);

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: [
      "refill-review-queue",
      urgency,
      triggeredBy,
      manualOnly,
      followUpOnly,
      pendingOnly,
    ],
    queryFn: () =>
      listRefillReviewQueue({
        status: "pending_doctor_approval",
        urgency: urgency === "all" ? undefined : urgency,
        triggeredBy: triggeredBy === "all" ? undefined : triggeredBy,
        manualReviewOnly: manualOnly,
        followUpOnly,
        pendingReviewOnly: pendingOnly,
        limit: 100,
      }),
    placeholderData: keepPreviousData,
  });

  return (
    <div className="min-h-screen bg-muted/30 px-4 py-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">Refill requests</h1>
            <p className="text-sm text-muted-foreground">
              Review patient and system-initiated refills. Approvals require your
              explicit action.
            </p>
          </div>
          {isFetching && !isLoading ? (
            <span className="text-xs text-muted-foreground">Refreshing…</span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Select
            value={urgency}
            onValueChange={(v) =>
              setUrgency(v as RefillReviewUrgency | "all")}
          >
            <SelectTrigger className="w-40" data-testid="filter-urgency">
              <SelectValue placeholder="Urgency" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All urgency</SelectItem>
              <SelectItem value="overdue">Overdue</SelectItem>
              <SelectItem value="due_soon">Due soon</SelectItem>
              <SelectItem value="routine">Routine</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={triggeredBy}
            onValueChange={(v) =>
              setTriggeredBy(v as RefillTriggeredBy | "all")}
          >
            <SelectTrigger className="w-44" data-testid="filter-triggered">
              <SelectValue placeholder="Source" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All sources</SelectItem>
              <SelectItem value="patient">Patient</SelectItem>
              <SelectItem value="system">System / reminder</SelectItem>
            </SelectContent>
          </Select>
          <Button
            type="button"
            variant={pendingOnly ? "default" : "outline"}
            size="sm"
            onClick={() => {
              setPendingOnly((v) => !v);
              setFollowUpOnly(false);
              setManualOnly(false);
            }}
            data-testid="filter-pending-review"
          >
            Pending review
          </Button>
          <Button
            type="button"
            variant={followUpOnly ? "default" : "outline"}
            size="sm"
            onClick={() => {
              setFollowUpOnly((v) => !v);
              setPendingOnly(false);
            }}
            data-testid="filter-follow-up"
          >
            Follow-up requested
          </Button>
          <Button
            type="button"
            variant={manualOnly ? "default" : "outline"}
            size="sm"
            onClick={() => {
              setManualOnly((v) => !v);
              setPendingOnly(false);
            }}
            data-testid="filter-manual-review"
          >
            Manual review only
          </Button>
        </div>

        {isLoading ? (
          <LoadingPanel label="Loading refill queue…" />
        ) : isError ? (
          <ErrorPanel error={error} onRetry={() => refetch()} />
        ) : (
          <RefillReviewQueuePanel items={data ?? []} />
        )}
      </div>
    </div>
  );
}

export default function DoctorRefillRequestsPage() {
  return (
    <ProtectedRoute
      allowedRoles={[
        "doctor",
        "doctor_owner",
        "cabinet_owner",
        "veterinarian",
        "superadmin",
      ]}
    >
      <DoctorRefillRequestsInner />
    </ProtectedRoute>
  );
}

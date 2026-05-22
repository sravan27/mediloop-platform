/**
 * Doctor refill request review — clinical context + actions.
 */

import * as React from "react";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RefillSchedulingHintPanel } from "@/components/prescriptions/RefillSchedulingHintPanel";
import { RefillRequestBadge } from "@/components/adherence/RefillRequestBadge";
import { RefillRequestActions } from "@/components/recurring/RefillRequestActions";
import { formatDosageSummaryDisplay } from "@/lib/prescriptions/structuredDosage";
import {
  triggeredByLabel,
  urgencyBadgeClass,
  urgencyLabel,
} from "@/lib/doctorRefill/refillReviewDisplay";
import { pageErrorMessage } from "@/lib/prescriptions/prescriptionErrorMessages";
import {
  flagRefillManualReview,
  requestRefillFollowUp,
  type RefillReviewContext,
} from "@/services/refillReviewApi";

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "PP");
  } catch {
    return iso;
  }
}

type Props = {
  review: RefillReviewContext;
  role: string | undefined;
  onMutated: () => void;
};

export function DoctorRefillReviewPanel({ review, role, onMutated }: Props) {
  const queryClient = useQueryClient();
  const { request, plan, item, flags } = review;
  const dosageSummary = formatDosageSummaryDisplay(item);

  const followUpMutation = useMutation({
    mutationFn: () => requestRefillFollowUp(request.id),
    onSuccess: () => {
      toast.success("Follow-up noted — patient may be contacted separately.");
      void queryClient.invalidateQueries({
        queryKey: ["refill-review", request.id],
      });
      onMutated();
    },
    onError: (err) => toast.error(pageErrorMessage(err)),
  });

  const manualFlagMutation = useMutation({
    mutationFn: () => flagRefillManualReview(request.id),
    onSuccess: () => {
      toast.success("Marked for manual review in this session.");
      void queryClient.invalidateQueries({
        queryKey: ["refill-review", request.id],
      });
      onMutated();
    },
    onError: (err) => toast.error(pageErrorMessage(err)),
  });

  const pending = request.status === "pending_doctor_approval";

  return (
    <div className="space-y-6" data-testid="doctor-refill-review">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-xl">{item.medicationName}</CardTitle>
          <div className="flex flex-wrap gap-2">
            <Badge
              variant="secondary"
              className={urgencyBadgeClass(review.urgency)}
            >
              {urgencyLabel(review.urgency)}
            </Badge>
            <RefillRequestBadge status={request.status} />
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs uppercase text-muted-foreground">Source</p>
            <p>{triggeredByLabel(request.triggeredBy)}</p>
          </div>
          <div>
            <p className="text-xs uppercase text-muted-foreground">Submitted</p>
            <p>{fmtDate(request.createdAt)}</p>
          </div>
          <div>
            <p className="text-xs uppercase text-muted-foreground">
              Structured dosage
            </p>
            <p data-testid="refill-review-dosage">{dosageSummary}</p>
          </div>
          <div>
            <p className="text-xs uppercase text-muted-foreground">
              Secured refill mode
            </p>
            <p>{plan.securedRefillMode ?? "inherit"}</p>
          </div>
          <div>
            <p className="text-xs uppercase text-muted-foreground">
              Last reminder sent
            </p>
            <p>{fmtDate(review.reminderVisibility.lastReminderSentAt)}</p>
          </div>
          <div>
            <p className="text-xs uppercase text-muted-foreground">
              Refills on plan
            </p>
            <p className="font-mono">
              {plan.refillsUsed} / {plan.totalAllowedRefills}
            </p>
          </div>
        </CardContent>
      </Card>

      <RefillSchedulingHintPanel hint={review.schedulingHint} />

      {flags.duplicateProtectionActive ? (
        <Card className="border-dashed" data-testid="duplicate-protection-note">
          <CardContent className="pt-6 text-sm text-muted-foreground">
            Duplicate protection is active: only one open refill request is
            allowed per recurring plan. Patients cannot submit a second request
            while this one is pending.
          </CardContent>
        </Card>
      ) : null}

      {review.adherence ? (
        <Card data-testid="refill-review-adherence">
          <CardHeader>
            <CardTitle className="text-lg">Adherence snapshot</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            <p>
              Score:{" "}
              <span className="font-mono">
                {review.adherence.adherenceScore ?? "—"}
              </span>
              {" · "}
              Risk: {review.adherence.adherenceRiskLevel ?? "—"}
            </p>
            {review.adherence.componentsPresent.length > 0 ? (
              <p className="mt-1 text-muted-foreground">
                Components: {review.adherence.componentsPresent.join(", ")}
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Recurring plan</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <span className="text-muted-foreground">Cycle: </span>
            {plan.cycleType}
            {plan.cycleDays != null ? ` (${plan.cycleDays} days)` : ""}
          </div>
          <div>
            <Link
              to={`/adherence/${plan.id}`}
              className="text-primary hover:underline"
            >
              Open adherence detail
            </Link>
          </div>
        </CardContent>
      </Card>

      {review.planRefillHistory.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Prior refill requests</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {review.planRefillHistory.slice(0, 5).map((h) => (
              <div
                key={h.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed pb-2 last:border-0"
              >
                <span className="font-mono text-xs">{h.id.slice(0, 8)}…</span>
                <RefillRequestBadge status={h.status} />
                <span className="text-muted-foreground">
                  {fmtDate(h.createdAt)}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {pending ? (
        <Card data-testid="doctor-refill-actions">
          <CardHeader>
            <CardTitle className="text-lg">Prescriber decision</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Approving sends the refill to your pharmacy inbox after your
              explicit decision. Nothing is auto-approved.
            </p>
            {(review.clinicalHolds.followUpRequested ||
              review.clinicalHolds.manualReviewFlagged) ? (
              <div className="flex flex-wrap gap-2">
                {review.clinicalHolds.followUpRequested ? (
                  <Badge variant="outline">Follow-up requested</Badge>
                ) : null}
                {review.clinicalHolds.manualReviewFlagged ? (
                  <Badge variant="outline">Manual review flagged</Badge>
                ) : null}
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={followUpMutation.isPending}
                onClick={() => followUpMutation.mutate()}
                data-testid="refill-request-follow-up"
              >
                Request patient follow-up
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={manualFlagMutation.isPending}
                onClick={() => manualFlagMutation.mutate()}
                data-testid="refill-flag-manual-review"
              >
                Mark manual review required
              </Button>
            </div>
            <RefillRequestActions
              refill={request}
              role={role}
              onMutated={onMutated}
            />
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="pt-6 text-sm text-muted-foreground">
            This refill request is no longer pending prescriber approval.
          </CardContent>
        </Card>
      )}
    </div>
  );
}

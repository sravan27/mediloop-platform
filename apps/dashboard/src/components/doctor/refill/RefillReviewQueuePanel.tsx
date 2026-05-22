/**
 * Doctor refill review queue — table + summary cards.
 */

import { Link } from "react-router-dom";
import { format } from "date-fns";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { RefillRequestBadge } from "@/components/adherence/RefillRequestBadge";
import {
  schedulingConfidenceClass,
  schedulingConfidenceLabel,
} from "@/lib/prescriptions/refillSchedulingDisplay";
import {
  reviewStatusLabel,
  triggeredByLabel,
  urgencyBadgeClass,
  urgencyLabel,
} from "@/lib/doctorRefill/refillReviewDisplay";
import type { RefillReviewQueueItem } from "@/services/refillReviewApi";

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return format(new Date(iso.slice(0, 10)), "PP");
  } catch {
    return iso;
  }
}

type Props = {
  items: RefillReviewQueueItem[];
};

export function RefillReviewQueuePanel({ items }: Props) {
  const pending = items.length;
  const overdue = items.filter((i) => i.urgency === "overdue").length;
  const manual = items.filter((i) => i.flags.manualReviewRequired).length;

  return (
    <div className="space-y-6" data-testid="refill-review-queue">
      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Pending review
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{pending}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Overdue window
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold text-red-700">{overdue}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Manual review
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{manual}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Pending refill requests</CardTitle>
        </CardHeader>
        <CardContent>
          {items.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No refill requests match your filters.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Urgency</TableHead>
                  <TableHead>Medication</TableHead>
                  <TableHead>Source</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Review</TableHead>
                  <TableHead>Next due</TableHead>
                  <TableHead>Confidence</TableHead>
                  <TableHead className="text-right">Review</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((row) => (
                  <TableRow key={row.request.id} data-testid="refill-queue-row">
                    <TableCell>
                      <Badge
                        variant="secondary"
                        className={urgencyBadgeClass(row.urgency)}
                      >
                        {urgencyLabel(row.urgency)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{row.medicationName}</div>
                      <div className="text-xs text-muted-foreground font-mono">
                        {row.request.id.slice(0, 8)}…
                      </div>
                    </TableCell>
                    <TableCell className="text-sm">
                      {triggeredByLabel(row.request.triggeredBy)}
                    </TableCell>
                    <TableCell>
                      <RefillRequestBadge status={row.request.status} />
                    </TableCell>
                    <TableCell className="text-sm">
                      <div className="flex flex-wrap gap-1">
                        {row.request.reviewStatus !== "pending_review" ? (
                          <Badge variant="outline" data-testid="queue-review-status">
                            {reviewStatusLabel(row.request.reviewStatus)}
                          </Badge>
                        ) : null}
                        {row.flags.followUpRequested ? (
                          <Badge variant="outline">Follow-up</Badge>
                        ) : null}
                        {row.flags.persistedManualReview ? (
                          <Badge variant="outline">Manual</Badge>
                        ) : null}
                      </div>
                      {row.request.reviewNote ? (
                        <p
                          className="mt-1 max-w-[14rem] truncate text-xs text-muted-foreground"
                          data-testid="queue-review-note"
                          title={row.request.reviewNote}
                        >
                          {row.request.reviewNote}
                        </p>
                      ) : null}
                      {row.request.reviewedAt ? (
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Reviewed {fmtDate(row.request.reviewedAt)}
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-sm">
                      {fmtDate(
                        row.schedulingHint.nextRefillDueDate ??
                          row.reminderVisibility.nextRefillDueDate,
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="secondary"
                        className={schedulingConfidenceClass(
                          row.schedulingHint.confidence,
                        )}
                      >
                        {schedulingConfidenceLabel(row.schedulingHint.confidence)}
                      </Badge>
                      {row.flags.manualReviewRequired ? (
                        <Badge variant="outline" className="ml-1">
                          Manual
                        </Badge>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right">
                      <Link
                        to={`/doctor/refill-requests/${row.request.id}`}
                        className="text-sm text-primary hover:underline"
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
  );
}

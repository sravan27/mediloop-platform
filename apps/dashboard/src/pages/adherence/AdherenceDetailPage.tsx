/**
 * Frontend PR 3 — read-only adherence + refill detail page.
 *
 * Mounts at `/adherence/:planId`. The page composes four sources:
 *
 *   1. `getRecurringPlan(planId)`        — basic plan facts
 *   2. `getLatestSnapshot(planId)`       — most recent adherence snapshot
 *   3. `listSnapshotHistory(planId, …)`  — older snapshots for the strip
 *   4. `listRefillRequests({ recurringPlanId })` — refill timeline
 *
 * Hard rules baked into this page (and exercised by the FE tests):
 *
 *   - All user-facing copy comes from `adherenceCopy.ts`.
 *   - The §11.2 severe-risk panel is rendered as a *discreet clinical
 *     signal* on the doctor view only — never as an alert/banner,
 *     and never shown to the patient (`SEVERE_RISK_COPY.patientHidden`).
 *   - "Score based on refill behaviour only" sentence appears whenever
 *     `componentsPresent = ["timing", "completion"]`.
 *   - We never render banned terminology (`BANNED_TERMS` from the copy
 *     bank). The accusation-guard FE test scans the rendered DOM.
 *
 * Both `latest`/`history`/`refills` queries tolerate 404s — these
 * surfaces existed before adherence was generally available, so
 * graceful empty states are mandatory.
 */

import * as React from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { ArrowLeft } from "lucide-react";

import ProtectedRoute from "@/components/routing/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { AdherenceRiskBadge } from "@/components/adherence/AdherenceRiskBadge";
import { ScoreBar } from "@/components/adherence/ScoreBar";
import { ComponentsPresentNote } from "@/components/adherence/ComponentsPresentNote";
import { RefillRequestBadge } from "@/components/adherence/RefillRequestBadge";
import { DoseConfirmationLogCard } from "@/components/adherence/DoseConfirmationLogCard";
import { DoseConfirmationTimelineCard } from "@/components/adherence/DoseConfirmationTimelineCard";
import { EmptyState } from "@/components/prescriptions/EmptyState";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import { RecurringPlanBadge } from "@/components/prescriptions/RecurringPlanBadge";
import { Badge } from "@/components/ui/badge";
import { RecurringPlanActionsPanel } from "@/components/recurring/RecurringPlanActionsPanel";
import { RefillRequestActions } from "@/components/recurring/RefillRequestActions";

import { useAuth } from "@/hooks/auth/useAuth";
import {
  ADHERENCE_COMPONENT_COPY,
  SEVERE_RISK_COPY,
} from "@/lib/adherence/adherenceCopy";
import { getRecurringPlan } from "@/services/prescriptionsApi";
import {
  getLatestSnapshot,
  listDoseConfirmations,
  listSnapshotHistory,
  type ApiAdherenceSnapshot,
} from "@/services/adherenceApi";
import {
  listRefillRequests,
  type ApiRecurringPlan,
  type ApiRefillRequest,
} from "@/services/recurringApi";

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "PP");
  } catch {
    return iso;
  }
}

function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "PP p");
  } catch {
    return iso;
  }
}

// ---------------------------------------------------------------------------
// Latest snapshot card
// ---------------------------------------------------------------------------

interface LatestProps {
  snapshot: ApiAdherenceSnapshot | null;
  isDoctor: boolean;
}

function LatestSnapshotCard({ snapshot, isDoctor }: LatestProps) {
  if (!snapshot) {
    return (
      <Card data-testid="adherence-latest">
        <CardHeader>
          <CardTitle className="text-lg">Latest adherence snapshot</CardTitle>
        </CardHeader>
        <CardContent>
          <EmptyState
            title="No snapshot yet"
            description="A snapshot is generated after each completed refill cycle."
          />
        </CardContent>
      </Card>
    );
  }

  const showSevere =
    isDoctor && snapshot.severeRiskTriggered && !SEVERE_RISK_COPY.patientHidden
      ? true
      : isDoctor && snapshot.severeRiskTriggered;

  return (
    <Card data-testid="adherence-latest">
      <CardHeader>
        <CardTitle className="flex items-center justify-between text-lg">
          <span>Latest adherence snapshot</span>
          <AdherenceRiskBadge level={snapshot.adherenceRiskLevel} />
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <ScoreBar
            label={ADHERENCE_COMPONENT_COPY.timing.label}
            value={snapshot.refillTimingScore}
            hint={ADHERENCE_COMPONENT_COPY.timing.hint}
          />
          <ScoreBar
            label={ADHERENCE_COMPONENT_COPY.completion.label}
            value={snapshot.refillCompletionScore}
            hint={ADHERENCE_COMPONENT_COPY.completion.hint}
          />
          <ScoreBar
            label="Overall"
            value={snapshot.adherenceScore}
            hint={`Updated ${fmtDate(snapshot.createdAt)}`}
          />
        </div>

        <ComponentsPresentNote
          componentsPresent={snapshot.componentsJson.componentsPresent}
          riskLevel={snapshot.adherenceRiskLevel}
          unscoredReason={snapshot.componentsJson.unscoredReason}
        />

        {showSevere ? (
          <div
            className="rounded-md border border-amber-300/60 bg-amber-50/40 px-3 py-2 text-sm"
            data-testid="severe-risk-signal"
            role="note"
          >
            <p className="font-medium">{SEVERE_RISK_COPY.label}</p>
            <p className="text-muted-foreground">
              {SEVERE_RISK_COPY.shortDescription}
            </p>
          </div>
        ) : null}

        <dl className="grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">
          <div>
            <dt className="font-medium text-foreground">Window</dt>
            <dd>
              {fmtDate(snapshot.windowStartDate)} →{" "}
              {fmtDate(snapshot.windowEndDate)}
            </dd>
          </div>
          <div>
            <dt className="font-medium text-foreground">Trigger</dt>
            <dd>{snapshot.triggeredByEvent}</dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// History strip
// ---------------------------------------------------------------------------

function HistoryCard({ snapshots }: { snapshots: ApiAdherenceSnapshot[] }) {
  if (snapshots.length === 0) {
    return null;
  }
  return (
    <Card data-testid="adherence-history">
      <CardHeader>
        <CardTitle className="text-lg">Snapshot history</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="space-y-2">
          {snapshots.map((s) => (
            <li
              key={s.id}
              data-snapshot-id={s.id}
              className="flex items-center justify-between rounded-md border border-muted-foreground/15 px-3 py-2 text-sm"
            >
              <div className="flex flex-col">
                <span className="font-medium">{fmtDate(s.createdAt)}</span>
                <span className="text-xs text-muted-foreground">
                  {s.triggeredByEvent}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs text-muted-foreground">
                  {typeof s.adherenceScore === "number"
                    ? `${s.adherenceScore.toFixed(0)}/100`
                    : "—"}
                </span>
                <AdherenceRiskBadge level={s.adherenceRiskLevel} />
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Refill timeline
// ---------------------------------------------------------------------------

interface RefillTimelineCardProps {
  refills: ApiRefillRequest[];
  role: string | undefined;
  onMutated?: () => void;
}

function RefillTimelineCard(
  { refills, role, onMutated }: RefillTimelineCardProps,
) {
  return (
    <Card data-testid="refill-timeline">
      <CardHeader>
        <CardTitle className="text-lg">Refill history</CardTitle>
      </CardHeader>
      <CardContent>
        {refills.length === 0 ? (
          <EmptyState
            title="No refill requests yet"
            description="When this plan opens its first cycle, the request will appear here."
          />
        ) : (
          <ol className="space-y-2">
            {refills.map((r) => (
              <li
                key={r.id}
                data-refill-id={r.id}
                className="rounded-md border border-muted-foreground/15 px-3 py-2 text-sm"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex flex-col">
                    <span className="font-medium">
                      {fmtDateTime(r.createdAt)}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      triggered by {r.triggeredBy}
                    </span>
                    {/* Reason is only rendered for the prescriber's
                        own decisions on rejected rows. Patients see
                        the status badge, not the clinical reason
                        free-text on this surface. */}
                    {r.status === "rejected" && r.doctorRejectionReason &&
                        isPrescriber(role)
                      ? (
                        <span className="mt-1 text-xs text-muted-foreground">
                          Reason: {r.doctorRejectionReason}
                        </span>
                      )
                      : null}
                  </div>
                  <RefillRequestBadge status={r.status} />
                </div>
                {/* Approve / reject CTAs collapse to null for
                    non-prescribers and for refills outside the
                    `pending_doctor_approval` status. */}
                <div className="mt-2">
                  <RefillRequestActions
                    refill={r}
                    role={role}
                    onMutated={onMutated}
                  />
                </div>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}

function isPrescriber(role: string | undefined): boolean {
  const r = (role ?? "").toLowerCase();
  return r === "doctor" || r === "veterinarian" || r === "superadmin";
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

function AdherenceDetailInner() {
  const navigate = useNavigate();
  const { planId } = useParams<{ planId: string }>();
  const { userRole } = useAuth();
  const role = (userRole ?? "").toLowerCase();
  const isDoctor = role === "doctor" || role === "veterinarian" ||
    role === "superadmin";
  const queryClient = useQueryClient();

  const planQuery = useQuery({
    queryKey: ["recurring-plan", planId],
    queryFn: () => getRecurringPlan(planId ?? ""),
    enabled: !!planId,
  });
  const latestQuery = useQuery({
    queryKey: ["adherence", planId, "latest"],
    queryFn: () => getLatestSnapshot(planId ?? ""),
    enabled: !!planId,
  });
  const historyQuery = useQuery({
    queryKey: ["adherence", planId, "history"],
    queryFn: () => listSnapshotHistory(planId ?? "", { limit: 10 }),
    enabled: !!planId,
  });
  const refillsQuery = useQuery({
    queryKey: ["refills", planId],
    queryFn: () =>
      listRefillRequests({ recurringPlanId: planId, limit: 50 }),
    enabled: !!planId,
  });

  // PR 9 — patient-reported dose log. Backend visibility is patient
  // + prescriber-of-record + superadmin (pharmacist/delivery get a
  // 404 from the route guard), so we only run the query for those
  // roles. A 404 surfaces as `data: []` via the catch below to keep
  // the page graceful when the patient has never logged anything.
  const isDoseViewer = role === "patient" || role === "doctor" ||
    role === "veterinarian" || role === "superadmin";
  const doseQuery = useQuery({
    queryKey: ["dose-confirmations", planId],
    queryFn: async () => {
      try {
        return await listDoseConfirmations(planId ?? "", { limit: 50 });
      } catch (_err) {
        // Cross-patient / wrong-tenant get a 404 from the backend.
        // The parent page already gates the surface; if a future
        // routing regression leaks through, we still keep the page
        // usable by returning an empty timeline.
        return [];
      }
    },
    enabled: !!planId && isDoseViewer,
  });

  const handleMutated = React.useCallback(() => {
    void queryClient.invalidateQueries({
      queryKey: ["recurring-plan", planId],
    });
    void queryClient.invalidateQueries({ queryKey: ["refills", planId] });
    void queryClient.invalidateQueries({
      queryKey: ["recurring-plans", "list"],
    });
  }, [queryClient, planId]);

  const handleDoseLogged = React.useCallback(() => {
    void queryClient.invalidateQueries({
      queryKey: ["dose-confirmations", planId],
    });
  }, [queryClient, planId]);

  if (!planId) {
    return (
      <div className="min-h-screen px-4 py-8">
        <ErrorPanel error={new Error("Missing plan id in URL.")} />
      </div>
    );
  }

  const planLoading = planQuery.isLoading;
  const planError = planQuery.isError;
  const latestLoading = latestQuery.isLoading;
  const historyLoading = historyQuery.isLoading;
  const refillsLoading = refillsQuery.isLoading;

  const plan = planQuery.data;
  const latest = latestQuery.data ?? null;
  const history = historyQuery.data ?? [];
  const refills = refillsQuery.data ?? [];
  const doseEntries = doseQuery.data ?? [];

  return (
    <div className="min-h-screen bg-muted/30 px-4 py-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate("/recurring-prescriptions")}
        >
          <ArrowLeft className="mr-2 h-3 w-3" />
          Back to recurring prescriptions
        </Button>

        {planLoading ? (
          <LoadingPanel label="Loading plan…" />
        ) : planError ? (
          <ErrorPanel
            error={planQuery.error}
            onRetry={() => planQuery.refetch()}
          />
        ) : !plan ? (
          <EmptyState
            title="Plan not found"
            description="This plan either doesn't exist or isn't visible from your workspace."
          />
        ) : (
          <>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center justify-between text-xl">
                  <span>Recurring plan</span>
                  <RecurringPlanBadge status={plan.status} />
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-xs uppercase text-muted-foreground">Cycle</p>
                  <p>
                    {plan.cycleType}
                    {plan.cycleDays != null ? ` · ${plan.cycleDays} day(s)` : ""}
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">
                    Refills used
                  </p>
                  <p className="font-mono">
                    {plan.refillsUsed} / {plan.totalAllowedRefills}
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">
                    Next eligible refill
                  </p>
                  <p>{fmtDate(plan.nextEligibleRefillDate)}</p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">
                    Reminder status
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {plan.reminderVisibility?.reminderDueSoon ? (
                      <Badge variant="secondary">Due soon</Badge>
                    ) : (
                      <span>—</span>
                    )}
                    {plan.reminderVisibility?.manualReviewRequired ? (
                      <Badge variant="outline">Manual review</Badge>
                    ) : null}
                  </div>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">
                    Last reminder sent
                  </p>
                  <p>
                    {fmtDate(
                      plan.reminderVisibility?.lastReminderSentAt ??
                        plan.lastReminderSentAt,
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">
                    Start / end
                  </p>
                  <p>
                    {fmtDate(plan.startDate)} → {fmtDate(plan.endDate)}
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Frontend PR 8 — prescriber-only lifecycle actions. Collapses
                to null for patients and for terminal-status plans. */}
            <RecurringPlanActionsPanel
              plan={plan as ApiRecurringPlan}
              role={userRole}
              onMutated={handleMutated}
            />

            {latestLoading ? (
              <LoadingPanel label="Loading adherence…" />
            ) : (
              <LatestSnapshotCard snapshot={latest} isDoctor={isDoctor} />
            )}

            {historyLoading ? (
              <LoadingPanel label="Loading history…" />
            ) : (
              <HistoryCard snapshots={history} />
            )}

            {/* PR 9 — patient-only "log a dose" entry point. The
                component itself collapses to null for non-patients,
                so the parent can render it unconditionally. The
                disclaimer that dose logs don't yet feed the score
                lives inside the card. */}
            <DoseConfirmationLogCard
              planId={planId}
              role={userRole}
              onLogged={handleDoseLogged}
            />

            {/* PR 9 — read-only timeline. Patients see "Your dose
                log"; prescribers see "Patient-reported dose log"
                with a read-only hint. Pharmacist + delivery roles
                never reach this page; the timeline component also
                collapses to null for unsupported roles as
                defence-in-depth. */}
            {isDoseViewer
              ? doseQuery.isLoading
                ? <LoadingPanel label="Loading dose log…" />
                : (
                  <DoseConfirmationTimelineCard
                    role={userRole}
                    entries={doseEntries}
                  />
                )
              : null}

            {refillsLoading ? (
              <LoadingPanel label="Loading refills…" />
            ) : (
              <RefillTimelineCard
                refills={refills}
                role={userRole}
                onMutated={handleMutated}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}

const AdherenceDetailPage = () => (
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
    <AdherenceDetailInner />
  </ProtectedRoute>
);

export default AdherenceDetailPage;

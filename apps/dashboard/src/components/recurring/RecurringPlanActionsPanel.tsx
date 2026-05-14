/**
 * Frontend PR 8 — recurring-plan lifecycle action panel.
 *
 * Decides which lifecycle CTAs to surface based on
 *   - viewer role (doctor / veterinarian / superadmin only)
 *   - plan.status:
 *       active  → Pause, End, Cancel
 *       paused  → Resume, End, Cancel
 *       ended   → (none — terminal)
 *       cancelled → (none — terminal)
 *
 * Patients see the plan but never the action panel; for them the
 * whole component collapses to `null`. The backend re-enforces all
 * of this — a stale tab that still shows a button still receives
 * a 403/404, surfaced via `pageErrorMessage()`.
 *
 * Pause and Resume are reversible and only need a one-click
 * confirmation. End and Cancel are irreversible and use the
 * `PlanLifecycleModal` with an optional reason field + destructive
 * button style.
 */

import * as React from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import {
  PlanLifecycleModal,
  type PlanLifecycleAction,
} from "@/components/recurring/PlanLifecycleModal";
import {
  cancelRecurringPlan,
  endRecurringPlan,
  pauseRecurringPlan,
  resumeRecurringPlan,
  type ApiRecurringPlan,
  type RecurringPlanStatus,
} from "@/services/recurringApi";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";
import { pageErrorMessage } from "@/lib/prescriptions/prescriptionErrorMessages";

export interface RecurringPlanActionsPanelProps {
  plan: ApiRecurringPlan;
  role: string | undefined;
  /** Fires on successful transition so the parent can invalidate
   *  the plan + refill queries and refetch the timeline. */
  onMutated?: () => void;
}

const PRESCRIBER_ROLES = new Set(["doctor", "veterinarian", "superadmin"]);

function actionsForStatus(
  status: RecurringPlanStatus,
): PlanLifecycleAction[] {
  switch (status) {
    case "active":
      return ["pause", "end", "cancel"];
    case "paused":
      return ["resume", "end", "cancel"];
    case "ended":
    case "cancelled":
      return [];
    default:
      return [];
  }
}

function ctaCopyFor(action: PlanLifecycleAction): string {
  switch (action) {
    case "pause":
      return "Pause refill reminders";
    case "resume":
      return "Resume refill reminders";
    case "end":
      return "End plan";
    case "cancel":
      return "Cancel plan";
  }
}

function isDestructive(action: PlanLifecycleAction): boolean {
  return action === "end" || action === "cancel";
}

export function RecurringPlanActionsPanel(
  props: RecurringPlanActionsPanelProps,
) {
  const { plan, role, onMutated } = props;
  const lowerRole = (role ?? "").toLowerCase();
  const isPrescriber = PRESCRIBER_ROLES.has(lowerRole);

  const [submitting, setSubmitting] = React.useState(false);
  const [modalAction, setModalAction] = React.useState<
    PlanLifecycleAction | null
  >(null);
  const [modalError, setModalError] = React.useState<string | null>(null);

  if (!isPrescriber) return null;
  const actions = actionsForStatus(plan.status);
  if (actions.length === 0) return null;

  async function runAction(
    action: PlanLifecycleAction,
    reason: string | null,
  ) {
    setSubmitting(true);
    setModalError(null);
    try {
      switch (action) {
        case "pause":
          await pauseRecurringPlan(plan.id);
          break;
        case "resume":
          await resumeRecurringPlan(plan.id);
          break;
        case "end":
          await endRecurringPlan(plan.id, reason);
          break;
        case "cancel":
          await cancelRecurringPlan(plan.id, reason);
          break;
      }
      toast.success(`Plan ${action === "resume" ? "resumed" : action + "d"}`);
      setModalAction(null);
      onMutated?.();
    } catch (err) {
      if (err instanceof PrescriptionsApiError) {
        const msg = pageErrorMessage(err) ?? "Could not update the plan.";
        if (modalAction != null) {
          setModalError(msg);
        } else {
          toast.error(msg);
        }
      } else {
        const msg = "Could not update the plan.";
        if (modalAction != null) setModalError(msg);
        else toast.error(msg);
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleClick(action: PlanLifecycleAction) {
    // Pause / Resume → single-click. End / Cancel → open modal.
    if (action === "pause" || action === "resume") {
      await runAction(action, null);
    } else {
      setModalAction(action);
      setModalError(null);
    }
  }

  return (
    <>
      <Card data-testid="plan-actions-panel">
        <CardHeader>
          <CardTitle className="text-lg">Plan actions</CardTitle>
          <p className="text-sm text-muted-foreground">
            Pause stops refill reminders while keeping the plan in place.
            End closes the plan when treatment is complete; Cancel
            withdraws a plan that was set up by mistake.
          </p>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {actions.map((action) => (
              <Button
                key={action}
                size="sm"
                variant={isDestructive(action) ? "outline" : "default"}
                onClick={() => void handleClick(action)}
                disabled={submitting}
                data-testid={`plan-action-${action}`}
                className={isDestructive(action)
                  ? "border-destructive/50 text-destructive hover:bg-destructive/5"
                  : undefined}
              >
                {ctaCopyFor(action)}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {modalAction
        ? (
          <PlanLifecycleModal
            action={modalAction}
            open={modalAction != null}
            submitting={submitting}
            errorMessage={modalError}
            onClose={() => {
              if (!submitting) {
                setModalAction(null);
                setModalError(null);
              }
            }}
            onConfirm={(reason) => void runAction(modalAction, reason)}
          />
        )
        : null}
    </>
  );
}

/**
 * Patient dashboard — refill reminder status + manual request CTA.
 */

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RefillSchedulingHintPanel } from "@/components/prescriptions/RefillSchedulingHintPanel";
import {
  derivePatientRefillUx,
  reminderVisibilityToSchedulingHint,
} from "@/lib/patientRefill/patientRefillUx";
import { pageErrorMessage } from "@/lib/prescriptions/prescriptionErrorMessages";
import {
  type ApiRecurringPlan,
  type ApiRecurringPlanReminderVisibility,
  type ApiRefillSchedulingHint,
} from "@/services/prescriptionsApi";
import {
  createPatientRefillRequest,
  type ApiRefillRequest,
} from "@/services/recurringApi";
type Props = {
  plan: ApiRecurringPlan;
  reminderVisibility?: ApiRecurringPlanReminderVisibility;
  schedulingHint?: ApiRefillSchedulingHint | null;
  refills?: ApiRefillRequest[];
  onRequested?: () => void;
};

export function PatientRefillReminderCard({
  plan,
  reminderVisibility,
  schedulingHint,
  refills,
  onRequested,
}: Props) {
  const queryClient = useQueryClient();
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const ux = derivePatientRefillUx(
    plan,
    reminderVisibility ?? plan.reminderVisibility,
    refills,
  );

  const hint =
    schedulingHint ??
    reminderVisibilityToSchedulingHint(
      reminderVisibility ?? plan.reminderVisibility,
    );

  const mutation = useMutation({
    mutationFn: () => createPatientRefillRequest(plan.id),
    onSuccess: () => {
      setSubmitError(null);
      void queryClient.invalidateQueries({ queryKey: ["refills", plan.id] });
      void queryClient.invalidateQueries({
        queryKey: ["recurring-plan", plan.id],
      });
      onRequested?.();
    },
    onError: (err: unknown) => {
      setSubmitError(pageErrorMessage(err));
    },
  });

  return (
    <Card data-testid="patient-refill-reminder">
      <CardHeader>
        <CardTitle className="text-lg">Refill reminders</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div data-testid="patient-refill-ux-state" data-state={ux.state}>
          <p className="font-medium">{ux.title}</p>
          <p className="mt-1 text-sm text-muted-foreground">{ux.description}</p>
          {ux.state === "pending" ? (
            <p
              className="mt-2 text-sm text-muted-foreground"
              data-testid="doctor-approval-required"
            >
              Doctor approval required — your pharmacy will only be involved
              after your prescriber approves the request.
            </p>
          ) : null}
        </div>

        <RefillSchedulingHintPanel hint={hint} compact />

        {ux.showRequestCta ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Button
              type="button"
              data-testid="request-refill-cta"
              disabled={mutation.isPending}
              onClick={() => mutation.mutate()}
            >
              {mutation.isPending ? "Submitting…" : "Request refill"}
            </Button>
            <p className="text-xs text-muted-foreground">
              This sends a request to your prescriber. It does not change your
              prescription or order medication automatically.
            </p>
          </div>
        ) : null}

        {submitError ? (
          <p className="text-sm text-destructive" role="alert">
            {submitError}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

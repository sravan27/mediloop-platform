import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  getPatientReminderPreferences,
  patchPatientReminderPreferences,
  type PatientRefillReminderPreferences,
} from "@/services/patientReminderPreferencesApi";

const HH_MM_RE = /^(\d{1,2}):(\d{2})$/;

function trimClock(value: string): string | null {
  const t = value.trim();
  if (!t) return null;
  const m = t.match(HH_MM_RE);
  if (!m) return undefined;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return undefined;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00`;
}

export function PatientRefillReminderSettings() {
  const queryClient = useQueryClient();
  const { data, isLoading, isError } = useQuery({
    queryKey: ["patient-reminder-preferences"],
    queryFn: getPatientReminderPreferences,
  });

  const [draft, setDraft] = React.useState<PatientRefillReminderPreferences | null>(
    null,
  );

  React.useEffect(() => {
    if (data) setDraft(data);
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: patchPatientReminderPreferences,
    onSuccess: (saved) => {
      setDraft(saved);
      void queryClient.invalidateQueries({
        queryKey: ["patient-reminder-preferences"],
      });
      toast.success("Refill reminder settings saved.");
    },
    onError: () => toast.error("Could not save refill reminder settings."),
  });

  if (isLoading || !draft) {
    return (
      <Card data-testid="patient-refill-reminder-settings-loading">
        <CardContent className="pt-6 text-sm text-muted-foreground">
          Loading refill reminder settings…
        </CardContent>
      </Card>
    );
  }

  if (isError) {
    return (
      <Card data-testid="patient-refill-reminder-settings-error">
        <CardContent className="pt-6 text-sm text-destructive">
          Could not load refill reminder settings.
        </CardContent>
      </Card>
    );
  }

  const handleSave = () => {
    const lead = draft.reminderLeadDays;
    if (!Number.isInteger(lead) || lead < 0 || lead > 60) {
      toast.error("Reminder lead time must be between 0 and 60 days.");
      return;
    }
    const qs = draft.quietHoursStart
      ? trimClock(draft.quietHoursStart.slice(0, 5))
      : null;
    const qe = draft.quietHoursEnd
      ? trimClock(draft.quietHoursEnd.slice(0, 5))
      : null;
    if (draft.quietHoursStart && qs === undefined) {
      toast.error("Quiet hours start must use HH:MM format.");
      return;
    }
    if (draft.quietHoursEnd && qe === undefined) {
      toast.error("Quiet hours end must use HH:MM format.");
      return;
    }
    saveMutation.mutate({
      refillRemindersEnabled: draft.refillRemindersEnabled,
      channels: draft.channels,
      reminderLeadDays: lead,
      allowManualReviewReminders: draft.allowManualReviewReminders,
      quietHoursStart: qs,
      quietHoursEnd: qe,
      timezone: draft.timezone?.trim() || null,
    });
  };

  return (
    <Card data-testid="patient-refill-reminder-settings">
      <CardHeader>
        <CardTitle className="text-left text-lg">Refill reminders</CardTitle>
        <p className="text-sm text-muted-foreground text-left">
          Control when we remind you that a medication refill may be due. We never
          order or approve refills automatically — you still request refills and
          your doctor reviews them.
        </p>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="refill-reminders-enabled">Refill reminders</Label>
          <Switch
            id="refill-reminders-enabled"
            data-testid="toggle-refill-reminders"
            checked={draft.refillRemindersEnabled}
            onCheckedChange={(checked) =>
              setDraft((d) => d && { ...d, refillRemindersEnabled: checked })
            }
          />
        </div>

        <fieldset
          className="space-y-3"
          disabled={!draft.refillRemindersEnabled}
        >
          <legend className="text-sm font-medium">Notification channels</legend>
          {(
            [
              ["inApp", "In-app"],
              ["push", "Push notifications"],
              ["sms", "SMS"],
              ["email", "Email (when available)"],
            ] as const
          ).map(([key, label]) => (
            <label
              key={key}
              className="flex items-center gap-2 text-sm"
              data-testid={`channel-${key}`}
            >
              <Checkbox
                checked={draft.channels[key]}
                onCheckedChange={(checked) =>
                  setDraft((d) =>
                    d && {
                      ...d,
                      channels: {
                        ...d.channels,
                        [key]: checked === true,
                      },
                    }
                  )
                }
              />
              {label}
            </label>
          ))}
        </fieldset>

        <div className="space-y-2">
          <Label htmlFor="reminder-lead-days">Remind me this many days before</Label>
          <Input
            id="reminder-lead-days"
            data-testid="input-reminder-lead-days"
            type="number"
            min={0}
            max={60}
            value={draft.reminderLeadDays}
            disabled={!draft.refillRemindersEnabled}
            onChange={(e) =>
              setDraft((d) =>
                d && {
                  ...d,
                  reminderLeadDays: Number.parseInt(e.target.value, 10) || 0,
                }
              )
            }
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="quiet-start">Quiet hours start (HH:MM)</Label>
            <Input
              id="quiet-start"
              data-testid="input-quiet-start"
              placeholder="22:00"
              disabled={!draft.refillRemindersEnabled}
              value={draft.quietHoursStart?.slice(0, 5) ?? ""}
              onChange={(e) =>
                setDraft((d) =>
                  d && { ...d, quietHoursStart: e.target.value || null }
                )
              }
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="quiet-end">Quiet hours end (HH:MM)</Label>
            <Input
              id="quiet-end"
              data-testid="input-quiet-end"
              placeholder="07:00"
              disabled={!draft.refillRemindersEnabled}
              value={draft.quietHoursEnd?.slice(0, 5) ?? ""}
              onChange={(e) =>
                setDraft((d) =>
                  d && { ...d, quietHoursEnd: e.target.value || null }
                )
              }
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="timezone">Timezone (IANA, optional)</Label>
          <Input
            id="timezone"
            data-testid="input-timezone"
            placeholder="Europe/Luxembourg"
            disabled={!draft.refillRemindersEnabled}
            value={draft.timezone ?? ""}
            onChange={(e) =>
              setDraft((d) =>
                d && { ...d, timezone: e.target.value.trim() || null }
              )
            }
          />
        </div>

        <label className="flex items-start gap-2 text-sm">
          <Checkbox
            data-testid="toggle-manual-review-reminders"
            checked={draft.allowManualReviewReminders}
            disabled={!draft.refillRemindersEnabled}
            onCheckedChange={(checked) =>
              setDraft((d) =>
                d && { ...d, allowManualReviewReminders: checked === true }
              )
            }
          />
          <span>
            Allow reminders when automatic refill timing is uncertain (manual
            review). We use cautious wording and never skip your doctor&apos;s
            approval.
          </span>
        </label>

        <Button
          type="button"
          data-testid="save-reminder-preferences"
          disabled={saveMutation.isPending}
          onClick={handleSave}
        >
          Save refill reminder settings
        </Button>
      </CardContent>
    </Card>
  );
}

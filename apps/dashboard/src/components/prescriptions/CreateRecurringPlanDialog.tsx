/**
 * Create a recurring refill plan from a signed prescription item.
 */

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { ApiPrescriptionItem } from "@/services/prescriptionsApi";
import type {
  CreateRecurringPlanBody,
  RecurringPlanCycleType,
  SecuredRefillMode,
} from "@/services/prescriptionsApi";
import { RefillSchedulingHintPanel } from "@/components/prescriptions/RefillSchedulingHintPanel";
import { formatDosageSummaryDisplay } from "@/lib/prescriptions/structuredDosage";
import { extractConsumptionHint } from "@/lib/prescriptions/recurringPlanDosageHint";
import { previewRefillScheduling } from "@/services/prescriptionsApi";

type Props = {
  open: boolean;
  prescriptionId: string;
  item: ApiPrescriptionItem | null;
  submitting?: boolean;
  onClose: () => void;
  onSubmit: (body: CreateRecurringPlanBody) => Promise<void>;
};

const CYCLE_TYPES: { value: RecurringPlanCycleType; label: string }[] = [
  { value: "days_supply", label: "Days supply" },
  { value: "monthly", label: "Monthly" },
  { value: "custom", label: "Custom interval" },
];

const SECURED_MODES: { value: SecuredRefillMode; label: string; hint: string }[] = [
  { value: "inherit", label: "Inherit", hint: "Use secured refill when source Rx is secured" },
  { value: "required", label: "Required", hint: "Each approved refill must mint secured artifact" },
  { value: "off", label: "Off", hint: "Legacy refill flow only" },
];

export function CreateRecurringPlanDialog({
  open,
  prescriptionId,
  item,
  submitting,
  onClose,
  onSubmit,
}: Props) {
  const [cycleType, setCycleType] = React.useState<RecurringPlanCycleType>("days_supply");
  const [cycleDays, setCycleDays] = React.useState("30");
  const [totalRefills, setTotalRefills] = React.useState("3");
  const [startDate, setStartDate] = React.useState(
    () => new Date().toISOString().slice(0, 10),
  );
  const [endDate, setEndDate] = React.useState("");
  const [requiresApproval, setRequiresApproval] = React.useState(true);
  const [securedMode, setSecuredMode] = React.useState<SecuredRefillMode>("inherit");
  const [notes, setNotes] = React.useState("");

  const dosageHint = item ? extractConsumptionHint(item) : null;

  const previewQuery = useQuery({
    queryKey: [
      "prescriptions",
      "scheduling-preview",
      prescriptionId,
      item?.id,
      startDate,
      cycleType,
      cycleDays,
    ],
    queryFn: () =>
      previewRefillScheduling(prescriptionId, item!.id, {
        startDate,
        cycleType,
        cycleDays:
          cycleType === "monthly"
            ? 30
            : Number(cycleDays) > 0
            ? Math.floor(Number(cycleDays))
            : null,
      }),
    enabled: open && Boolean(item?.id),
    staleTime: 30_000,
  });

  React.useEffect(() => {
    if (!open) return;
    setStartDate(new Date().toISOString().slice(0, 10));
  }, [open]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!item) return;
    const refills = Number(totalRefills);
    if (!Number.isFinite(refills) || refills <= 0) return;

    const body: CreateRecurringPlanBody = {
      cycleType,
      totalAllowedRefills: Math.floor(refills),
      startDate,
      endDate: endDate.trim() || null,
      requiresDoctorApprovalEachTime: requiresApproval,
      securedRefillMode: securedMode,
      notes: notes.trim() || null,
    };
    if (cycleType === "days_supply" || cycleType === "custom") {
      const days = Number(cycleDays);
      if (Number.isFinite(days) && days > 0) {
        body.cycleDays = Math.floor(days);
      }
    }
    await onSubmit(body);
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto" data-testid="create-recurring-plan-dialog">
        <DialogHeader>
          <DialogTitle>Start recurring plan</DialogTitle>
          <DialogDescription>
            {item?.medicationName ?? "—"} — patient refill schedule after signing.
          </DialogDescription>
        </DialogHeader>

        {item ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="rounded-md border bg-muted/40 px-3 py-2 text-sm">
              <p className="text-muted-foreground">
                <span className="font-medium text-foreground">Posology: </span>
                {formatDosageSummaryDisplay(item)}
              </p>
              {dosageHint?.requiresManualReview ? (
                <p className="mt-1 text-amber-700" data-testid="dosage-manual-review-hint">
                  Complex schedule — plan can be created; refill timing may need manual review.
                </p>
              ) : null}
              {dosageHint && !dosageHint.canEstimate && !dosageHint.requiresManualReview ? (
                <p className="mt-1 text-destructive">
                  Add structured dosage (e.g. daily count) before creating a plan.
                </p>
              ) : null}
            </div>

            <RefillSchedulingHintPanel
              hint={previewQuery.data}
              loading={previewQuery.isLoading}
              compact
            />

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Cycle type</Label>
                <Select
                  value={cycleType}
                  onValueChange={(v) => setCycleType(v as RecurringPlanCycleType)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CYCLE_TYPES.map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {cycleType !== "monthly" ? (
                <div className="space-y-1.5">
                  <Label htmlFor="cycle-days">Cycle days</Label>
                  <Input
                    id="cycle-days"
                    type="number"
                    min={1}
                    value={cycleDays}
                    onChange={(e) => setCycleDays(e.target.value)}
                  />
                </div>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="start-date">Start date</Label>
                <Input
                  id="start-date"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="end-date">End date (optional)</Label>
                <Input
                  id="end-date"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="total-refills">Number of refills allowed</Label>
              <Input
                id="total-refills"
                type="number"
                min={1}
                value={totalRefills}
                onChange={(e) => setTotalRefills(e.target.value)}
              />
            </div>

            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold">Secured refill mode</legend>
              <RadioGroup
                value={securedMode}
                onValueChange={(v) => setSecuredMode(v as SecuredRefillMode)}
                className="space-y-1"
                data-testid="secured-refill-mode-group"
              >
                {SECURED_MODES.map((m) => (
                  <div key={m.value} className="flex items-start gap-2">
                    <RadioGroupItem value={m.value} id={`secured-${m.value}`} className="mt-0.5" />
                    <div>
                      <Label htmlFor={`secured-${m.value}`} className="cursor-pointer font-normal">
                        {m.label}
                      </Label>
                      <p className="text-xs text-muted-foreground">{m.hint}</p>
                    </div>
                  </div>
                ))}
              </RadioGroup>
            </fieldset>

            <div className="flex items-center justify-between rounded-lg border p-3">
              <Label htmlFor="requires-approval" className="cursor-pointer font-normal">
                Doctor approval required each refill
              </Label>
              <Switch
                id="requires-approval"
                checked={requiresApproval}
                onCheckedChange={setRequiresApproval}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="plan-notes">Notes (optional)</Label>
              <Input
                id="plan-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  submitting ||
                  Boolean(dosageHint && !dosageHint.canEstimate && !dosageHint.requiresManualReview)
                }
                data-testid="create-recurring-plan-submit"
              >
                {submitting ? "Creating…" : "Create plan"}
              </Button>
            </DialogFooter>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

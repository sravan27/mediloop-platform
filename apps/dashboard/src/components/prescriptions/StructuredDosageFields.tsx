/**
 * Optional structured posology fields on prescription line items (schema v1).
 */

import * as React from "react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DOSE_UNITS,
  DOSAGE_ROUTES,
  DURATION_UNITS,
  FREQUENCY_TYPES,
  INTERVAL_UNITS,
  type StructuredDosage,
} from "@/lib/prescriptions/structuredDosage";

export type StructuredDosageFormValues = {
  doseQuantity: string;
  doseUnit: string;
  frequencyType: string;
  dailyCount: string;
  intervalEvery: string;
  intervalUnit: string;
  durationQuantity: string;
  durationUnit: string;
  route: string;
  freeTextInstructions: string;
};

export const EMPTY_STRUCTURED_DOSAGE: StructuredDosageFormValues = {
  doseQuantity: "",
  doseUnit: "tablet",
  frequencyType: "",
  dailyCount: "1",
  intervalEvery: "8",
  intervalUnit: "hour",
  durationQuantity: "",
  durationUnit: "",
  route: "",
  freeTextInstructions: "",
};

type Props = {
  values: StructuredDosageFormValues;
  onChange: (next: StructuredDosageFormValues) => void;
  disabled?: boolean;
};

export function StructuredDosageFields({ values, onChange, disabled }: Props) {
  const set = <K extends keyof StructuredDosageFormValues>(
    field: K,
    value: StructuredDosageFormValues[K],
  ) => onChange({ ...values, [field]: value });

  return (
    <div
      className="space-y-4 rounded-lg border border-dashed border-slate-200 bg-slate-50/80 p-4"
      data-testid="structured-dosage-fields"
    >
      <p className="text-sm font-medium text-slate-800">Structured dosage (optional)</p>
      <p className="text-xs text-muted-foreground">
        Legacy free-text instructions remain supported. Complex schedules may be flagged for manual review.
      </p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="sd-dose-qty">Dose quantity</Label>
          <Input
            id="sd-dose-qty"
            type="number"
            min={0}
            step="any"
            disabled={disabled}
            value={values.doseQuantity}
            onChange={(e) => set("doseQuantity", e.target.value)}
            placeholder="e.g. 1"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sd-dose-unit">Dose unit</Label>
          <Select
            value={values.doseUnit}
            onValueChange={(v) => set("doseUnit", v)}
            disabled={disabled}
          >
            <SelectTrigger id="sd-dose-unit">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DOSE_UNITS.map((u) => (
                <SelectItem key={u} value={u}>
                  {u.replace(/_/g, " ")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sd-route">Route</Label>
          <Select
            value={values.route || "__none"}
            onValueChange={(v) => set("route", v === "__none" ? "" : v)}
            disabled={disabled}
          >
            <SelectTrigger id="sd-route">
              <SelectValue placeholder="—" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none">—</SelectItem>
              {DOSAGE_ROUTES.map((r) => (
                <SelectItem key={r} value={r}>
                  {r.replace(/_/g, " ")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="sd-freq-type">Frequency type</Label>
          <Select
            value={values.frequencyType || "__none"}
            onValueChange={(v) => set("frequencyType", v === "__none" ? "" : v)}
            disabled={disabled}
          >
            <SelectTrigger id="sd-freq-type">
              <SelectValue placeholder="—" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none">—</SelectItem>
              {FREQUENCY_TYPES.map((t) => (
                <SelectItem key={t} value={t}>
                  {t.replace(/_/g, " ")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {values.frequencyType === "daily_count" ? (
          <div className="space-y-1.5">
            <Label htmlFor="sd-daily-count">Times per day</Label>
            <Input
              id="sd-daily-count"
              type="number"
              min={1}
              disabled={disabled}
              value={values.dailyCount}
              onChange={(e) => set("dailyCount", e.target.value)}
            />
          </div>
        ) : null}

        {values.frequencyType === "interval" ? (
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <Label htmlFor="sd-interval-every">Every</Label>
              <Input
                id="sd-interval-every"
                type="number"
                min={1}
                disabled={disabled}
                value={values.intervalEvery}
                onChange={(e) => set("intervalEvery", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Unit</Label>
              <Select
                value={values.intervalUnit}
                onValueChange={(v) => set("intervalUnit", v)}
                disabled={disabled}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INTERVAL_UNITS.map((u) => (
                    <SelectItem key={u} value={u}>
                      {u}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="sd-duration-qty">Duration</Label>
          <Input
            id="sd-duration-qty"
            type="number"
            min={0}
            disabled={disabled || values.durationUnit === "until_finished" ||
              values.durationUnit === "ongoing"}
            value={values.durationQuantity}
            onChange={(e) => set("durationQuantity", e.target.value)}
            placeholder="e.g. 7"
          />
        </div>
        <div className="space-y-1.5">
          <Label>Duration unit</Label>
          <Select
            value={values.durationUnit || "__none"}
            onValueChange={(v) => set("durationUnit", v === "__none" ? "" : v)}
            disabled={disabled}
          >
            <SelectTrigger>
              <SelectValue placeholder="—" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none">—</SelectItem>
              {DURATION_UNITS.map((u) => (
                <SelectItem key={u} value={u}>
                  {u.replace(/_/g, " ")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="sd-free-text">Free-text instructions</Label>
        <Input
          id="sd-free-text"
          disabled={disabled}
          value={values.freeTextInstructions}
          onChange={(e) => set("freeTextInstructions", e.target.value)}
          placeholder="e.g. Take with food; avoid alcohol"
        />
      </div>
    </div>
  );
}

export type { StructuredDosage };

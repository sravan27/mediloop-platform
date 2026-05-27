import * as React from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  countryLabel,
  jurisdictionSourceLabel,
  type PrescriptionJurisdictionSource,
} from "@/lib/prescriptions/resolvePrescriptionJurisdiction";
import {
  PRESCRIPTION_COUNTRY_OPTIONS,
  type PrescriptionCountryCode,
} from "@/lib/prescriptions/prescriptionCountryCodes";

export interface PrescriptionJurisdictionFieldProps {
  countryCode: PrescriptionCountryCode;
  source: PrescriptionJurisdictionSource;
  manuallyOverridden: boolean;
  disabled?: boolean;
  errorMessage?: string;
  onCountryChange: (
    code: PrescriptionCountryCode,
    source: PrescriptionJurisdictionSource,
  ) => void;
}

export function PrescriptionJurisdictionField({
  countryCode,
  source,
  manuallyOverridden,
  disabled,
  errorMessage,
  onCountryChange,
}: PrescriptionJurisdictionFieldProps) {
  const [expanded, setExpanded] = React.useState(false);
  const showPicker = expanded || manuallyOverridden;

  const summarySource = manuallyOverridden
    ? jurisdictionSourceLabel("manual")
    : jurisdictionSourceLabel(source);

  return (
    <div
      className="rounded-lg border border-border/80 bg-muted/20 p-3"
      data-testid="prescription-jurisdiction-field"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Prescription context
          </p>
          <p className="text-sm">
            <span className="text-muted-foreground">Jurisdiction: </span>
            <span className="font-medium text-foreground">
              {countryLabel(countryCode)}
            </span>
          </p>
          <p className="text-xs text-muted-foreground">
            Based on {summarySource}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 shrink-0 gap-1 px-2"
          disabled={disabled}
          onClick={() => setExpanded((v) => !v)}
          data-testid="prescription-jurisdiction-change"
        >
          {showPicker ? (
            <>
              Hide
              <ChevronUp className="h-4 w-4" />
            </>
          ) : (
            <>
              Change
              <ChevronDown className="h-4 w-4" />
            </>
          )}
        </Button>
      </div>

      {showPicker ? (
        <div className="mt-3 space-y-1.5 border-t border-border/60 pt-3">
          <Label htmlFor="countryCode">Jurisdiction (country)</Label>
          <Select
            value={countryCode}
            onValueChange={(v) =>
              onCountryChange(v as PrescriptionCountryCode, "manual")}
          >
            <SelectTrigger
              id="countryCode"
              aria-invalid={Boolean(errorMessage)}
            >
              <SelectValue placeholder="Select a country" />
            </SelectTrigger>
            <SelectContent>
              {PRESCRIPTION_COUNTRY_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {errorMessage ? (
            <p
              className="text-sm text-destructive"
              data-error-field="countryCode"
            >
              {errorMessage}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

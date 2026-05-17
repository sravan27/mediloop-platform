import { Info } from "lucide-react";
import { PRESCRIPTION_REFERENCE_COPY } from "../catalogCompliance";

interface PrescriptionReferenceNoticeProps {
  className?: string;
  compact?: boolean;
}

export function PrescriptionReferenceNotice({
  className = "",
  compact = false,
}: PrescriptionReferenceNoticeProps) {
  return (
    <div
      role="note"
      className={`flex gap-2 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 ${
        compact ? "p-2 text-xs" : "p-3 text-sm"
      } ${className}`}
      data-testid="prescription-reference-notice"
    >
      <Info className={`shrink-0 text-amber-700 ${compact ? "h-4 w-4" : "h-5 w-5"}`} aria-hidden />
      <p>{PRESCRIPTION_REFERENCE_COPY}</p>
    </div>
  );
}

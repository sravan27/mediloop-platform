import { AlertTriangle } from "lucide-react";

export function PharmacyBatchExpiryWarning({
  expiryDate,
}: {
  expiryDate: string | null | undefined;
}) {
  if (!expiryDate) return null;
  return (
    <p
      className="mt-1 flex items-center gap-1 text-xs text-amber-800"
      data-testid="pharmacy-batch-expired-warning"
      role="status"
    >
      <AlertTriangle className="h-3 w-3 shrink-0" />
      Batch expired ({expiryDate})
    </p>
  );
}

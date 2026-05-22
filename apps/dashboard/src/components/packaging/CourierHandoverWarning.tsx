import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export interface CourierHandoverWarningProps {
  warningMessage: string | null;
  courierDisplayName: string | null;
  assignmentConfirmed: boolean;
  slaStatus: string | null;
}

export function CourierHandoverWarning({
  warningMessage,
  courierDisplayName,
  assignmentConfirmed,
  slaStatus,
}: CourierHandoverWarningProps) {
  if (!warningMessage && !courierDisplayName) return null;

  return (
    <Alert
      variant={warningMessage ? "destructive" : "default"}
      data-testid="courier-handover-warning"
    >
      <AlertTitle>Courier handover</AlertTitle>
      <AlertDescription className="space-y-1 text-sm">
        {courierDisplayName ? (
          <p>
            Assigned courier: <strong>{courierDisplayName}</strong>
            {assignmentConfirmed ? " (confirmed)" : " (not confirmed)"}
          </p>
        ) : null}
        {slaStatus ? <p>SLA: {slaStatus.replace("_", " ")}</p> : null}
        {warningMessage ? <p>{warningMessage}</p> : null}
      </AlertDescription>
    </Alert>
  );
}

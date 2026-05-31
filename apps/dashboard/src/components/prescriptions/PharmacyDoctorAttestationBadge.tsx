import { Badge } from "@/components/ui/badge";
import type { ApiPharmacyInboxUploadTrustSummary } from "@/services/pharmacyApi";

export function PharmacyDoctorAttestationBadge({
  summary,
}: {
  summary: ApiPharmacyInboxUploadTrustSummary | null | undefined;
}) {
  const status = summary?.doctorAttestationStatus ??
    (summary?.trustStatus === "DOCTOR_ATTESTED" ? "attested" : null);

  if (!status) {
    return <span className="text-xs text-muted-foreground">Not attested</span>;
  }

  if (status === "attested") {
    return (
      <Badge variant="success" data-testid="inbox-doctor-approved">
        Doctor approved
      </Badge>
    );
  }

  if (status === "declined") {
    return (
      <Badge variant="destructive" data-testid="inbox-doctor-declined">
        Doctor declined
      </Badge>
    );
  }

  return (
    <Badge variant="secondary" data-testid="inbox-doctor-pending">
      Awaiting doctor
    </Badge>
  );
}

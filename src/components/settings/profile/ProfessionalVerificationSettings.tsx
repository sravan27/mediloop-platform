import React from "react";
import ProfessionalStampSignature from "@/components/settings/profile/ProfessionalStampSignature";
import { QualificationsSection } from "@/components/settings/profile/QualificationsSection";
import { PROFESSIONAL_SETTINGS_SECTION_IDS } from "@/utils/dashboard/professionalStampSettingsPath";
import { UserRole } from "@/types/role";

export type ProfessionalVerificationRole = "doctor" | "pharmacist";

/**
 * Shared “Settings → Professional settings” block for doctors and pharmacists:
 * stamp/signature (R2 + professional-assets) and qualification document slots.
 */
export function ProfessionalVerificationSettings({
  role,
}: {
  role: ProfessionalVerificationRole;
}) {
  const userRole = role === "doctor" ? UserRole.Doctor : UserRole.Pharmacist;

  return (
    <div className="space-y-8">
      {role === "doctor" ? (
        <p className="text-sm text-muted-foreground">
          Stamp, signature, and qualification documents used for verification and clinical
          workflows. Keep them up to date (LuxTrust and platform checks may require them).
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">
          Business hours, delivery, and branch details are managed from your{" "}
          <strong>Pharmacy profile</strong> (sidebar). Below: stamp, signature, and
          qualification documents for verification and compliance.
        </p>
      )}
      <section
        id={PROFESSIONAL_SETTINGS_SECTION_IDS.stampSignature}
        className="scroll-mt-24"
      >
        <h2 className="text-lg font-semibold mb-3">Stamp &amp; signature</h2>
        <ProfessionalStampSignature userRole={userRole} />
      </section>
      <section
        id={PROFESSIONAL_SETTINGS_SECTION_IDS.qualifications}
        className="scroll-mt-24"
      >
        <h2 className="text-lg font-semibold mb-3">Qualifications</h2>
        <QualificationsSection role={role} variant="manage" />
      </section>
    </div>
  );
}

export default ProfessionalVerificationSettings;

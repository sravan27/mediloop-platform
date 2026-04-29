import React from "react";
import SignatureStampWebPanel from "@/components/professional/signature-stamp/SignatureStampWebPanel";
import { UserRole } from "@/types/role";

interface ProfessionalStampSignatureProps {
  userRole: UserRole.Doctor | UserRole.Pharmacist;
}

/**
 * Doctor / pharmacist stamp & signature — web flow (mobile-parity UI) + R2 via professional-assets API.
 * Reference mobile designs live under src/components/mobile (not imported here).
 */
const ProfessionalStampSignature: React.FC<ProfessionalStampSignatureProps> = (
  props,
) => {
  return <SignatureStampWebPanel userRole={props.userRole} />;
};

export default ProfessionalStampSignature;

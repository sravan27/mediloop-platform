import React from "react";
import SignatureStampWebPanel from "@/components/professional/signature-stamp/SignatureStampWebPanel";
import { UserRole } from "@/types/role";

/** @deprecated Prefer Settings → professional tab `ProfessionalStampSignature` */
const DoctorStampSignature: React.FC<{
  stampUrl: string | null;
  signatureUrl: string | null;
}> = () => <SignatureStampWebPanel userRole={UserRole.Doctor} />;

export default DoctorStampSignature;

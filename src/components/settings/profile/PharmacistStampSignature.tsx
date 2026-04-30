import React from "react";
import SignatureStampWebPanel from "@/components/professional/signature-stamp/SignatureStampWebPanel";
import { UserRole } from "@/types/role";

/** @deprecated Prefer Settings professional tab */
const PharmacistStampSignature: React.FC<{
  stampUrl: string | null;
  signatureUrl: string | null;
}> = () => <SignatureStampWebPanel userRole={UserRole.Pharmacist} />;

export default PharmacistStampSignature;

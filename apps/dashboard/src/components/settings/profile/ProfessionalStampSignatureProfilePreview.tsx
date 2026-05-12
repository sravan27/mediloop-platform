import React from "react";
import { useRecoilValue } from "recoil";
import { useAuth } from "@/hooks/auth/useAuth";
import { Button } from "@/components/ui/button";
import {
  doctorLogoUrlState,
  doctorSignatureUrlState,
  pharmacistStampUrlState,
  pharmacistSignatureUrlState,
} from "@/store/images/atoms";
import {
  buildProfessionalSettingsHref,
  PROFESSIONAL_SETTINGS_SECTION_IDS,
} from "@/utils/dashboard/professionalStampSettingsPath";
import { useLocation } from "react-router-dom";
import { UserRole } from "@/types/role";
import { ImageOff, PenLine, Stamp } from "lucide-react";

/**
 * Profile tab: read-only stamp/signature preview. Editing lives under Settings → Professional.
 */
export function ProfessionalStampSignatureProfilePreview({
  userRole,
}: {
  userRole: UserRole.Doctor | UserRole.Pharmacist;
}) {
  const { profile } = useAuth();
  const location = useLocation();
  const doctorStamp = useRecoilValue(doctorLogoUrlState);
  const doctorSig = useRecoilValue(doctorSignatureUrlState);
  const pharmStamp = useRecoilValue(pharmacistStampUrlState);
  const pharmSig = useRecoilValue(pharmacistSignatureUrlState);

  const isDoctor = userRole === UserRole.Doctor;
  const stampUrl = isDoctor
    ? doctorStamp || profile?.doctor_logo_url || null
    : pharmStamp || profile?.pharmacist_stamp_url || null;
  const signatureUrl = isDoctor
    ? doctorSig || profile?.doctor_signature_url || null
    : pharmSig || profile?.pharmacist_signature_url || null;

  const manageHref = buildProfessionalSettingsHref(
    `${location.pathname}${location.search}`,
    PROFESSIONAL_SETTINGS_SECTION_IDS.stampSignature,
  );

  const preview = (label: string, url: string | null, Icon: typeof Stamp) => (
    <div className="rounded-lg border bg-muted/30 p-4">
      <div className="mb-2 flex items-center gap-2 text-sm font-medium text-foreground">
        <Icon className="h-4 w-4 text-muted-foreground" />
        {label}
      </div>
      {url ? (
        <div className="flex justify-center rounded-md bg-white p-4">
          <img
            src={url}
            alt={label}
            className="max-h-40 max-w-full object-contain"
          />
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed bg-background py-10 text-center text-sm text-muted-foreground">
          <ImageOff className="h-8 w-8 opacity-50" />
          <span>No {label.toLowerCase()} on file yet.</span>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        Preview of what will appear on documents. To create or replace assets, use professional
        settings.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        {preview("Stamp", stampUrl, Stamp)}
        {preview("Signature", signatureUrl, PenLine)}
      </div>
      <div>
        <Button type="button" asChild>
          <a href={manageHref}>Manage stamp and signatures</a>
        </Button>
      </div>
    </div>
  );
}

export default ProfessionalStampSignatureProfilePreview;

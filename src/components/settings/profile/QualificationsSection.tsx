import React, { useId, useState } from "react";
import { useLocation } from "react-router-dom";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { FileCheck, GraduationCap, Info } from "lucide-react";
import {
  buildProfessionalSettingsHref,
  PROFESSIONAL_SETTINGS_SECTION_IDS,
} from "@/utils/dashboard/professionalStampSettingsPath";

export type QualificationsRole = "doctor" | "pharmacist";

const DOCTOR_SLOTS: { id: string; label: string; description: string }[] = [
  {
    id: "diploma",
    label: "Professional / medical degree",
    description: "Diploma or certificate of your primary professional qualification.",
  },
  {
    id: "license",
    label: "Medical practice license",
    description: "Current license to practice in your jurisdiction (or EU recognition where applicable).",
  },
  {
    id: "identity",
    label: "Professional identity",
    description: "Government-issued ID or document linking you to your professional registration.",
  },
  {
    id: "other",
    label: "Additional supporting document",
    description: "Optional: specialist titles, CPD, or other items requested during verification.",
  },
];

const PHARMACIST_SLOTS: { id: string; label: string; description: string }[] = [
  {
    id: "diploma",
    label: "Pharmacy degree / diploma",
    description: "Certificate of your pharmacy or relevant professional qualification.",
  },
  {
    id: "license",
    label: "Pharmacist license",
    description: "Current registration with the competent authority (e.g. Ordre des pharmaciens).",
  },
  {
    id: "identity",
    label: "Professional identity",
    description: "Government-issued ID or document linking you to your registration as a pharmacist.",
  },
  {
    id: "other",
    label: "Additional supporting document",
    description: "Optional: CPD, establishment links, or items requested during verification.",
  },
];

type SlotState = Record<string, { fileName: string | null; updatedAt: string | null }>;

export type QualificationsSectionVariant = "manage" | "summary";

/**
 * Register of qualification documents for LuxTrust / platform verification.
 * `summary`: read-only overview + link to Settings → Professional (uploads live there).
 * `manage`: full upload UI (used under Settings → Professional settings).
 */
export function QualificationsSection({
  role,
  variant = "manage",
}: {
  role: QualificationsRole;
  variant?: QualificationsSectionVariant;
}) {
  const slots = role === "doctor" ? DOCTOR_SLOTS : PHARMACIST_SLOTS;
  const formId = useId();
  const [slotState, setSlotState] = useState<SlotState>({});
  const location = useLocation();

  const manageQualificationsHref = buildProfessionalSettingsHref(
    `${location.pathname}${location.search}`,
    PROFESSIONAL_SETTINGS_SECTION_IDS.qualifications,
  );

  const onPick = (id: string, files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    setSlotState((prev) => ({
      ...prev,
      [id]: { fileName: f.name, updatedAt: new Date().toISOString() },
    }));
  };

  if (variant === "summary") {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <GraduationCap className="h-5 w-5" />
            Qualifications
          </h2>
          <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
            Overview of the documents used for professional verification. Uploads and updates are done
            under <strong>Settings → Professional settings</strong>.
          </p>
        </div>

        <Alert>
          <Info className="h-4 w-4" />
          <AlertTitle>Read-only overview</AlertTitle>
          <AlertDescription>
            This tab is for reference. Add or change files in Settings → Professional settings (same
            place as stamp and signature).
          </AlertDescription>
        </Alert>

        <div className="flex flex-wrap gap-2">
          <Button type="button" asChild>
            <a href={manageQualificationsHref}>Manage qualifications</a>
          </Button>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {slots.map((slot) => (
            <Card key={slot.id} className="overflow-hidden">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="text-base leading-snug">{slot.label}</CardTitle>
                  <Badge variant="outline" className="shrink-0 text-muted-foreground">
                    Manage in settings
                  </Badge>
                </div>
                <CardDescription>{slot.description}</CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold flex items-center gap-2">
          <GraduationCap className="h-5 w-5" />
          Qualifications
        </h2>
        <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
          Upload the documents your verification flow requires. The LuxTrust identity process may ask you to
          confirm or supplement these. Keep your account complete so verifications are not blocked.
        </p>
      </div>

      <Alert>
        <Info className="h-4 w-4" />
        <AlertTitle>Verification & LuxTrust</AlertTitle>
        <AlertDescription>
          Identity and professional checks may combine our document register with LuxTrust. Upload clear,
          legible scans (PDF or image). The platform may require these files before certain actions
          (e.g. electronic signatures, prescribing workflows).
        </AlertDescription>
      </Alert>

      <div className="grid gap-4 md:grid-cols-2">
        {slots.map((slot) => {
          const st = slotState[slot.id];
          const inputId = `${formId}-${slot.id}`;
          return (
            <Card key={slot.id} className="overflow-hidden">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="text-base leading-snug">{slot.label}</CardTitle>
                  {st?.fileName ? (
                    <Badge variant="secondary" className="shrink-0">
                      <FileCheck className="h-3 w-3 mr-1" />
                      Added
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="shrink-0 text-muted-foreground">
                      Not set
                    </Badge>
                  )}
                </div>
                <CardDescription>{slot.description}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {st?.fileName ? (
                  <p className="text-sm text-foreground break-all" title={st.fileName}>
                    {st.fileName}
                  </p>
                ) : null}
                <div>
                  <Label htmlFor={inputId} className="text-xs text-muted-foreground mb-1 block">
                    PDF or image
                  </Label>
                  <Input
                    id={inputId}
                    type="file"
                    accept="image/*,.pdf,application/pdf"
                    className="cursor-pointer"
                    onChange={(e) => onPick(slot.id, e.target.files)}
                  />
                </div>
                {st?.updatedAt && (
                  <p className="text-xs text-muted-foreground">
                    Marked: {new Date(st.updatedAt).toLocaleString()}
                  </p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

export default QualificationsSection;

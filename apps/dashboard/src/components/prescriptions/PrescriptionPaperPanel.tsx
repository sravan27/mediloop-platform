/**
 * View / print / save-as-PDF for a signed prescription paper layout.
 */
import * as React from "react";
import { FileText, Printer } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { ApiPrescription, ApiPrescriptionItem } from "@/services/prescriptionsApi";
import type { UserProfile } from "@/types/user";
import { resolveProfessionalStampSettingsPath } from "@/utils/dashboard/professionalStampSettingsPath";
import {
  formatPrescriberAddressFromProfile,
  PrescriptionPaperDocument,
} from "./PrescriptionPaperDocument";

const PAPER_ELIGIBLE_STATUSES = new Set([
  "signed",
  "sent_to_patient",
  "sent_to_pharmacy",
  "fulfilled",
  "partially_fulfilled",
]);

const PRINT_ROOT_ID = "prescription-paper-print";

export interface PrescriptionPaperPanelProps {
  prescription: ApiPrescription;
  items: ApiPrescriptionItem[];
  profile: UserProfile | null;
  /** Owning prescriber or superadmin — controls visibility */
  visible: boolean;
}

export function PrescriptionPaperPanel({
  prescription,
  items,
  profile,
  visible,
}: PrescriptionPaperPanelProps) {
  const [open, setOpen] = React.useState(false);

  if (!visible || !PAPER_ELIGIBLE_STATUSES.has(prescription.status)) {
    return null;
  }

  if (items.length === 0) {
    return null;
  }

  const prescriberName =
    prescription.prescriberDisplayName?.trim() ||
    profile?.full_name?.trim() ||
    "Prescriber";
  const patientName =
    prescription.patientDisplayName?.trim() || "Patient";
  const practiceLogoUrl = profile?.doctor_logo_url ?? null;
  const signatureUrl = profile?.doctor_signature_url ?? null;
  const prescriberIdentifier = profile?.license_number?.trim() || null;
  const prescriberAddress = profile
    ? formatPrescriberAddressFromProfile(profile)
    : null;
  const prescriptionReference = (
    prescription.officialPrescriptionId ??
    prescription.id.slice(0, 8).toUpperCase()
  ).trim();
  const qrValue = (
    prescription.officialPrescriptionQrPayloadRef ??
    `mediloop:prescription:${prescription.id}`
  ).trim();
  const missingAssets = !practiceLogoUrl || !signatureUrl;
  const settingsHref = resolveProfessionalStampSettingsPath(
    null,
    `/prescriptions/${prescription.id}`,
  );

  function handlePrint() {
    setOpen(true);
    requestAnimationFrame(() => {
      window.print();
    });
  }

  return (
    <>
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #${PRINT_ROOT_ID}, #${PRINT_ROOT_ID} * {
            visibility: visible !important;
          }
          #${PRINT_ROOT_ID} {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
          }
        }
      `}</style>

      <Card data-testid="prescription-paper-panel">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-lg">
            <FileText className="h-5 w-5" />
            Paper prescription
          </CardTitle>
          <CardDescription>
            View the signed prescription with your practice stamp and signature
            from Professional settings. Use Print or Save as PDF for a copy.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setOpen(true)}
            data-testid="view-paper-prescription"
          >
            View paper version
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handlePrint}
            data-testid="save-paper-prescription-pdf"
          >
            <Printer className="mr-2 h-4 w-4" />
            Save as PDF
          </Button>
          {missingAssets ? (
            <p className="w-full text-sm text-amber-700" data-testid="paper-assets-hint">
              Upload your{" "}
              <Link to={settingsHref} className="underline font-medium">
                practice stamp and signature
              </Link>{" "}
              to include them on the paper prescription.
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto print:max-w-none print:border-0 print:shadow-none">
          <DialogHeader className="print:hidden">
            <DialogTitle>Paper prescription</DialogTitle>
            <DialogDescription>
              Preview before printing. Choose &quot;Save as PDF&quot; in the print
              dialog to download a file.
            </DialogDescription>
          </DialogHeader>

          <PrescriptionPaperDocument
            prescription={prescription}
            items={items}
            prescriberName={prescriberName}
            prescriberAddress={prescriberAddress}
            patientName={patientName}
            patientAddress={null}
            practiceLogoUrl={practiceLogoUrl}
            signatureUrl={signatureUrl}
            prescriberIdentifier={prescriberIdentifier}
            prescriptionReference={prescriptionReference}
            qrValue={qrValue || null}
            printRootId={PRINT_ROOT_ID}
          />

          <DialogFooter className="print:hidden">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Close
            </Button>
            <Button
              type="button"
              onClick={() => window.print()}
              data-testid="dialog-print-paper"
            >
              <Printer className="mr-2 h-4 w-4" />
              Print / Save as PDF
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

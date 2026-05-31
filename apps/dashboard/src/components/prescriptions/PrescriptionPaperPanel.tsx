/**
 * View / print / save-as-PDF for signed prescription with verification codes.
 */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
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
import { getPrescriptionDocumentVerification } from "@/services/prescriptionsApi";
import type { UserProfile } from "@/types/user";
import { resolveProfessionalStampSettingsPath } from "@/utils/dashboard/professionalStampSettingsPath";
import { prescriptionBarcodesEnabled } from "@/lib/prescriptions/prescriptionDocumentVerification";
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
  visible: boolean;
}

export function PrescriptionPaperPanel({
  prescription,
  items,
  profile,
  visible,
}: PrescriptionPaperPanelProps) {
  const [open, setOpen] = React.useState(false);

  const verificationQuery = useQuery({
    queryKey: ["prescriptions", "document-verification", prescription.id],
    queryFn: () => getPrescriptionDocumentVerification(prescription.id),
    enabled: visible && PAPER_ELIGIBLE_STATUSES.has(prescription.status),
    retry: 1,
  });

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
  const prescriberAddress = profile
    ? formatPrescriberAddressFromProfile(profile)
    : null;
  const missingAssets = !practiceLogoUrl || !signatureUrl;
  const settingsHref = resolveProfessionalStampSettingsPath(
    null,
    `/prescriptions/${prescription.id}`,
  );
  const showBarcodes = prescriptionBarcodesEnabled() &&
    (verificationQuery.data?.metadata.barcodesEnabled ?? true);

  function handlePrint() {
    window.print();
  }

  const verificationReady = verificationQuery.data;

  return (
    <>
      <style>{`
        @media screen {
          #${PRINT_ROOT_ID} {
            position: fixed;
            left: -10000px;
            top: 0;
            width: 210mm;
            pointer-events: none;
            opacity: 0;
            overflow: hidden;
            height: 0;
          }
        }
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
            opacity: 1;
          }
        }
      `}</style>

      {verificationReady ? (
        <div aria-hidden className="screen-only-hidden-print">
          <PrescriptionPaperDocument
            prescription={prescription}
            items={items}
            prescriberName={prescriberName}
            prescriberAddress={prescriberAddress}
            patientName={patientName}
            patientAddress={null}
            practiceLogoUrl={practiceLogoUrl}
            signatureUrl={signatureUrl}
            verification={verificationReady.metadata}
            qrPayload={verificationReady.qrPayload}
            verificationUrl={verificationReady.verificationUrl}
            showBarcodes={showBarcodes}
            printRootId={PRINT_ROOT_ID}
          />
        </div>
      ) : null}

      <Card data-testid="prescription-paper-panel">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-lg">
            <FileText className="h-5 w-5" />
            Paper prescription
          </CardTitle>
          <CardDescription>
            Signed document with QR verification and optional barcodes. Stamp
            and signature are applied from Professional settings.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setOpen(true)}
            disabled={verificationQuery.isLoading || verificationQuery.isError}
            data-testid="view-paper-prescription"
          >
            View paper version
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handlePrint}
            disabled={!verificationReady}
            data-testid="save-paper-prescription-pdf"
          >
            <Printer className="mr-2 h-4 w-4" />
            Save as PDF
          </Button>
          {verificationQuery.isError ? (
            <div className="flex w-full flex-wrap items-center gap-2">
              <p className="text-sm text-destructive">
                Could not load verification metadata.
                {verificationQuery.error instanceof Error &&
                verificationQuery.error.message
                  ? ` ${verificationQuery.error.message}`
                  : " Try again after refresh."}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void verificationQuery.refetch()}
              >
                Retry
              </Button>
            </div>
          ) : null}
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
              QR links to server-side verification (no clinical data in the code).
              Use Print / Save as PDF to export.
            </DialogDescription>
          </DialogHeader>

          {verificationReady ? (
            <PrescriptionPaperDocument
              prescription={prescription}
              items={items}
              prescriberName={prescriberName}
              prescriberAddress={prescriberAddress}
              patientName={patientName}
              patientAddress={null}
              practiceLogoUrl={practiceLogoUrl}
              signatureUrl={signatureUrl}
              verification={verificationReady.metadata}
              qrPayload={verificationReady.qrPayload}
              verificationUrl={verificationReady.verificationUrl}
              showBarcodes={showBarcodes}
              printRootId="prescription-paper-preview"
            />
          ) : (
            <p className="text-sm text-muted-foreground">Loading document…</p>
          )}

          <DialogFooter className="print:hidden">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Close
            </Button>
            <Button
              type="button"
              onClick={() => window.print()}
              disabled={!verificationReady}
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

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { ArrowLeft, FileUp, Upload } from "lucide-react";
import { useSearchParams } from "react-router-dom";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState } from "@/components/prescriptions/EmptyState";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import {
  PrescriptionTrustStatusBadge,
  PrescriptionTrustTimeline,
} from "@/components/patient/prescriptions/PrescriptionTrustTimeline";
import { AttestedUploadArtifactPanel } from "@/components/patient/prescriptions/AttestedUploadArtifactPanel";
import { UploadPrescriptionLinkPanel } from "@/components/patient/prescriptions/UploadPrescriptionLinkPanel";
import {
  completePrescriptionDocumentUpload,
  confirmPrescriptionDoctorEmail,
  getPrescriptionDocument,
  listPrescriptionDocuments,
  presignPrescriptionDocumentUpload,
  PrescriptionDocumentsApiError,
  sha256HexFromFile,
  skipPrescriptionDoctorAttestation,
  type ApiPrescriptionDoctorEmailLookup,
  type ApiPrescriptionDoctorAttestation,
  type ApiPrescriptionDocument,
  type ApiPrescriptionOcrResult,
} from "@/services/prescriptionDocumentsApi";
import { toast } from "@/components/ui/use-toast";
import {
  OCR_REUPLOAD_TIPS,
  ocrConfidenceBadgeLabel,
  ocrConfidenceLevel,
  ocrHasPrescriberHints,
  ocrNeedsEmailVerification,
} from "@/lib/prescriptions/prescriptionOcrDisplay";

const ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";

function OcrReuploadGuidance() {
  return (
    <div
      className="rounded-md border border-dashed bg-muted/30 p-3 text-muted-foreground"
      data-testid="ocr-reupload-guidance"
    >
      <p className="font-medium text-foreground">Tips for a clearer scan</p>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        {OCR_REUPLOAD_TIPS.map((tip) => (
          <li key={tip}>{tip}</li>
        ))}
      </ul>
      <p className="mt-2">
        Upload a new file from your uploads list, or enter the doctor&apos;s email
        below to continue.
      </p>
    </div>
  );
}

function OcrAnalysisSummary({
  ocrStatus,
  ocrResult,
}: {
  ocrStatus: string;
  ocrResult: ApiPrescriptionOcrResult | null;
}) {
  if (ocrStatus === "PENDING" || ocrStatus === "PROCESSING") {
    return null;
  }

  const hasHints = ocrHasPrescriberHints(ocrResult);
  const needsEmailVerification = ocrNeedsEmailVerification(ocrResult);
  const confidenceLevel = needsEmailVerification
    ? ocrConfidenceLevel(ocrResult)
    : null;

  return (
    <Card data-testid="ocr-analysis-summary">
      <CardHeader>
        <CardTitle className="text-lg">Document analysis</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        {ocrStatus === "FAILED" ? (
          <>
            <p className="text-muted-foreground">
              We could not finish reading this scan because of a technical issue.
              Your original file is still stored safely — enter the prescriber&apos;s
              email below or continue without doctor attestation.
            </p>
            {ocrResult?.errorMessage ? (
              <p className="text-xs text-muted-foreground">
                Details: {ocrResult.errorMessage}
              </p>
            ) : null}
          </>
        ) : ocrStatus === "SKIPPED" ? (
          <p className="text-muted-foreground">
            Automatic reading was not run for this upload. Enter the
            prescriber&apos;s email below if you want doctor attestation.
          </p>
        ) : hasHints ? (
          <>
            <p className="text-muted-foreground">
              We found the following details on your scan. Confirm or correct them
              before requesting doctor attestation.
            </p>
            {needsEmailVerification ? (
              <Badge
                variant="outline"
                className="border-amber-300 bg-amber-50 text-amber-900"
                data-testid="ocr-confidence-badge"
              >
                {ocrConfidenceBadgeLabel(confidenceLevel ?? "low")}
              </Badge>
            ) : null}
            {ocrResult?.extractedDoctorName ? (
              <p>
                <span className="text-muted-foreground">Doctor: </span>
                {ocrResult.extractedDoctorName}
              </p>
            ) : null}
            {ocrResult?.extractedDoctorEmail ? (
              <p>
                <span className="text-muted-foreground">Email: </span>
                {ocrResult.extractedDoctorEmail}
              </p>
            ) : null}
            {ocrResult?.extractedRpps ? (
              <p>
                <span className="text-muted-foreground">Professional ID: </span>
                {ocrResult.extractedRpps}
              </p>
            ) : null}
          </>
        ) : (
          <>
            <p className="text-muted-foreground">
              Analysis finished, but we could not read a prescriber email from this
              scan. That is common for handwritten, faded, or low-quality photos.
            </p>
            <OcrReuploadGuidance />
          </>
        )}
      </CardContent>
    </Card>
  );
}

function UploadPanel({ onUploaded }: { onUploaded: (id: string) => void }) {
  const [file, setFile] = React.useState<File | null>(null);
  const uploadMutation = useMutation({
    mutationFn: async (selected: File) => {
      const contentType = selected.type || "application/octet-stream";
      const presign = await presignPrescriptionDocumentUpload(contentType);
      const putRes = await fetch(presign.putUrl, {
        method: "PUT",
        headers: { "Content-Type": contentType },
        body: selected,
      });
      if (!putRes.ok) {
        throw new PrescriptionDocumentsApiError(
          "Failed to upload file to storage",
          putRes.status,
          "storage_upload_failed",
        );
      }
      const fileHash = await sha256HexFromFile(selected);
      return await completePrescriptionDocumentUpload({
        documentId: presign.documentId,
        key: presign.key,
        contentType: presign.contentType,
        fileSize: selected.size,
        fileHash,
      });
    },
    onSuccess: (document) => {
      toast({
        title: "Prescription uploaded",
        description:
          "Your document is stored unchanged. Integrity protection is active.",
      });
      onUploaded(document.id);
    },
    onError: (err) => {
      toast({
        variant: "destructive",
        title: "Upload failed",
        description:
          err instanceof PrescriptionDocumentsApiError
            ? err.message
            : "Please try again.",
      });
    },
  });

  return (
    <Card data-testid="upload-prescription-panel">
      <CardHeader>
        <CardTitle className="text-lg">Upload a paper prescription</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Upload a photo or PDF from a doctor who is not on Mediloop. Mediloop
          stores the original file unchanged and tracks integrity — it does not
          treat uploads as automatically authentic.
        </p>
        <div className="space-y-2">
          <Label htmlFor="prescription-file">Prescription file</Label>
          <Input
            id="prescription-file"
            type="file"
            accept={ACCEPT}
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </div>
        <Button
          disabled={!file || uploadMutation.isPending}
          onClick={() => file && uploadMutation.mutate(file)}
        >
          {uploadMutation.isPending ? (
            <>Uploading…</>
          ) : (
            <>
              <Upload className="mr-2 h-4 w-4" />
              Upload prescription
            </>
          )}
        </Button>
      </CardContent>
    </Card>
  );
}

function DoctorAttestationPanel({
  documentId,
  ocrStatus,
  ocrResult,
  doctorEmailLookup,
  doctorAttestation,
  onUpdated,
}: {
  documentId: string;
  ocrStatus: string;
  ocrResult: ApiPrescriptionOcrResult | null;
  doctorEmailLookup: ApiPrescriptionDoctorEmailLookup | null;
  doctorAttestation: ApiPrescriptionDoctorAttestation | null;
  onUpdated: () => void;
}) {
  const [manualEmail, setManualEmail] = React.useState("");
  const ocrPending = ocrStatus === "PENDING" || ocrStatus === "PROCESSING";
  const ocrFailed = ocrStatus === "FAILED";
  const ocrSkipped = ocrStatus === "SKIPPED";
  const ocrComplete = ocrStatus === "COMPLETED" || ocrSkipped;
  const hasOcrHints = ocrHasPrescriberHints(ocrResult);
  const confirmed = doctorEmailLookup?.matchStatus === "CONFIRMED";

  const confirmMutation = useMutation({
    mutationFn: (input: { lookupId?: string; email?: string }) =>
      confirmPrescriptionDoctorEmail(documentId, input),
    onSuccess: () => {
      toast({
        title: "Doctor email confirmed",
        description: "An attestation request email was sent to the doctor.",
      });
      onUpdated();
    },
    onError: (err) => {
      toast({
        variant: "destructive",
        title: "Could not confirm email",
        description:
          err instanceof PrescriptionDocumentsApiError
            ? err.message
            : "Please try again.",
      });
    },
  });

  const skipMutation = useMutation({
    mutationFn: () => skipPrescriptionDoctorAttestation(documentId),
    onSuccess: () => {
      toast({
        title: "Continuing without doctor attestation",
        description: "The pharmacy will still verify the prescription.",
      });
      onUpdated();
    },
    onError: (err) => {
      toast({
        variant: "destructive",
        title: "Action failed",
        description:
          err instanceof PrescriptionDocumentsApiError
            ? err.message
            : "Please try again.",
      });
    },
  });

  if (ocrPending) {
    return (
      <Card className="border-dashed" data-testid="doctor-attestation-panel">
        <CardHeader>
          <CardTitle className="text-lg">Doctor attestation</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>
            Reading your scan for prescriber details. This can take a few seconds
            for photos and handwritten prescriptions.
          </p>
        </CardContent>
      </Card>
    );
  }

  if (ocrFailed) {
    return (
      <Card className="border-dashed" data-testid="doctor-attestation-panel">
        <CardHeader>
          <CardTitle className="text-lg">Doctor attestation</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>
            Document analysis did not finish because of a technical issue. You can
            still enter the prescriber&apos;s email manually or continue without
            attestation — your pharmacy will review the original scan.
          </p>
          <div className="flex max-w-md flex-col gap-2">
            <Label htmlFor="doctor-email-fallback">Doctor email</Label>
            <Input
              id="doctor-email-fallback"
              type="email"
              value={manualEmail}
              onChange={(e) => setManualEmail(e.target.value)}
              placeholder="dr.example@clinic.com"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={!manualEmail.trim() || confirmMutation.isPending}
                onClick={() =>
                  confirmMutation.mutate({ email: manualEmail.trim() })
                }
              >
                Add doctor email
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={skipMutation.isPending}
                onClick={() => skipMutation.mutate()}
              >
                Continue without attestation
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!ocrComplete) {
    return (
      <Card className="border-dashed" data-testid="doctor-attestation-panel">
        <CardHeader>
          <CardTitle className="text-lg">Doctor attestation</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>
            Document analysis is still in progress. You can wait or enter the
            prescriber&apos;s email manually.
          </p>
          <div className="flex max-w-md flex-col gap-2">
            <Label htmlFor="doctor-email-fallback">Doctor email</Label>
            <Input
              id="doctor-email-fallback"
              type="email"
              value={manualEmail}
              onChange={(e) => setManualEmail(e.target.value)}
              placeholder="dr.example@clinic.com"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={!manualEmail.trim() || confirmMutation.isPending}
                onClick={() =>
                  confirmMutation.mutate({ email: manualEmail.trim() })
                }
              >
                Add doctor email
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={skipMutation.isPending}
                onClick={() => skipMutation.mutate()}
              >
                Continue without attestation
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (confirmed && doctorAttestation) {
    const attestationPending =
      doctorAttestation.status === "pending" ||
      doctorAttestation.status === "opened";
    return (
      <Card data-testid="doctor-attestation-panel">
        <CardHeader>
          <CardTitle className="text-lg">Doctor attestation</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>
            Email confirmed:{" "}
            <span className="font-medium">{doctorEmailLookup?.inputEmail}</span>
          </p>
          {attestationPending ? (
            <p className="text-muted-foreground">
              Attestation request sent to {doctorAttestation.doctorEmail}.
              Waiting for the doctor&apos;s response.
            </p>
          ) : doctorAttestation.status === "attested" ? (
            <p className="text-emerald-700">
              The doctor confirmed they issued this prescription.
            </p>
          ) : doctorAttestation.status === "declined" ? (
            <p className="text-muted-foreground">
              The doctor indicated they did not issue this prescription.
            </p>
          ) : null}
        </CardContent>
      </Card>
    );
  }

  if (confirmed) {
    return (
      <Card data-testid="doctor-attestation-panel">
        <CardHeader>
          <CardTitle className="text-lg">Doctor attestation</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>
            Email confirmed:{" "}
            <span className="font-medium">{doctorEmailLookup?.inputEmail}</span>
          </p>
          {doctorEmailLookup?.matchedDoctorName ? (
            <p className="text-muted-foreground">
              Mediloop doctor found: {doctorEmailLookup.matchedDoctorName}
            </p>
          ) : (
            <p className="text-muted-foreground">
              This doctor is not registered on Mediloop — an external attestation
              can be requested.
            </p>
          )}
        </CardContent>
      </Card>
    );
  }

  const suggestedEmail =
    doctorEmailLookup?.inputEmail ?? ocrResult?.extractedDoctorEmail ?? "";
  const suggestedName =
    doctorEmailLookup?.matchedDoctorName ??
    doctorEmailLookup?.inputName ??
    ocrResult?.extractedDoctorName ??
    null;
  const foundInDirectory = doctorEmailLookup?.matchStatus === "FOUND";

  return (
    <Card className="border-dashed" data-testid="doctor-attestation-panel">
      <CardHeader>
        <CardTitle className="text-lg">Doctor attestation</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm text-muted-foreground">
        {suggestedEmail ? (
          <div className="space-y-2 rounded-md border bg-muted/30 p-3 text-foreground">
            <p className="font-medium">Suggested doctor from OCR</p>
            {suggestedName ? <p>{suggestedName}</p> : null}
            <p>{suggestedEmail}</p>
            {foundInDirectory ? (
              <p className="text-xs text-emerald-700">
                Match found in the Mediloop directory.
              </p>
            ) : (
              <p className="text-xs">
                No Mediloop account found for this email — you can still confirm
                or correct the address.
              </p>
            )}
          </div>
        ) : (
          <p>
            {hasOcrHints
              ? "Review the suggested prescriber below, or enter a different professional email."
              : "No prescriber email was found on this scan. Enter the doctor&apos;s professional email address."}
          </p>
        )}

        <div className="flex max-w-md flex-col gap-2">
          {!suggestedEmail ? (
            <>
              <Label htmlFor="doctor-email-manual">Doctor email</Label>
              <Input
                id="doctor-email-manual"
                type="email"
                value={manualEmail}
                onChange={(e) => setManualEmail(e.target.value)}
                placeholder="dr.example@clinic.com"
              />
            </>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={confirmMutation.isPending}
              onClick={() => {
                if (doctorEmailLookup?.id) {
                  confirmMutation.mutate({ lookupId: doctorEmailLookup.id });
                  return;
                }
                const email = (manualEmail || suggestedEmail).trim();
                if (email) confirmMutation.mutate({ email });
              }}
            >
              {suggestedEmail
                ? "Confirm doctor email"
                : "Add doctor email"}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={skipMutation.isPending}
                onClick={() => skipMutation.mutate()}
              >
                Continue without attestation
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function DocumentDetail({
  documentId,
  onBack,
}: {
  documentId: string;
  onBack: () => void;
}) {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["prescription-documents", "detail", documentId],
    queryFn: () => getPrescriptionDocument(documentId),
    refetchInterval: (query) => {
      const ocrStatus = query.state.data?.document.ocrStatus;
      const attestationStatus = query.state.data?.doctorAttestation?.status;
      if (ocrStatus === "PENDING" || ocrStatus === "PROCESSING") {
        return 2000;
      }
      if (attestationStatus === "pending" || attestationStatus === "opened") {
        return 5000;
      }
      return false;
    },
  });

  if (isLoading) return <LoadingPanel label="Loading document…" />;
  if (isError) {
    return <ErrorPanel error={error} onRetry={() => refetch()} />;
  }
  if (!data) return null;

  const { document, ocrResult, doctorEmailLookup, doctorAttestation, linkedPrescription } = data;

  return (
    <div className="space-y-6" data-testid="uploaded-prescription-detail">
      <Button variant="outline" size="sm" onClick={onBack}>
        <ArrowLeft className="mr-2 h-4 w-4" />
        Back to uploads
      </Button>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">Uploaded prescription</h2>
          <p className="text-sm text-muted-foreground">
            Uploaded {format(new Date(document.createdAt), "PPp")}
          </p>
        </div>
        <PrescriptionTrustStatusBadge status={document.trustStatus} />
      </div>

      <UploadPrescriptionLinkPanel
        document={document}
        linkedPrescription={linkedPrescription}
        onUpdated={() => void refetch()}
      />

      {document.trustStatus === "DOCTOR_ATTESTED" ? (
        <Alert className="border-emerald-200 bg-emerald-50" data-testid="doctor-attested-next-step">
          <AlertTitle>Doctor confirmed this prescription</AlertTitle>
          <AlertDescription>
            Your digital attested copy is available below. Link this upload to a
            signed e-prescription and send it to your pharmacy when you are ready.
          </AlertDescription>
        </Alert>
      ) : null}

      <AttestedUploadArtifactPanel
        documentId={documentId}
        trustStatus={document.trustStatus}
        trustEvents={events}
        variant="patient"
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Trust timeline</CardTitle>
        </CardHeader>
        <CardContent>
          <PrescriptionTrustTimeline
            trustStatus={document.trustStatus}
            ocrStatus={document.ocrStatus}
            ocrHasPrescriberHints={ocrHasPrescriberHints(ocrResult)}
            ocrNeedsEmailVerification={ocrNeedsEmailVerification(ocrResult)}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Document integrity</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p className="text-muted-foreground">
            Your original file is stored unchanged. A secure fingerprint helps
            detect tampering. Final verification remains the pharmacist&apos;s
            professional responsibility.
          </p>
          {document.originalFileUrl ? (
            <Button variant="outline" size="sm" asChild>
              <a
                href={document.originalFileUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                View original document
              </a>
            </Button>
          ) : null}
        </CardContent>
      </Card>

      <OcrAnalysisSummary ocrStatus={document.ocrStatus} ocrResult={ocrResult} />

      <DoctorAttestationPanel
        documentId={documentId}
        ocrStatus={document.ocrStatus}
        ocrResult={ocrResult}
        doctorEmailLookup={doctorEmailLookup}
        doctorAttestation={doctorAttestation}
        onUpdated={() => {
          void refetch();
        }}
      />
    </div>
  );
}

function DocumentListItem({
  document,
  onOpen,
}: {
  document: ApiPrescriptionDocument;
  onOpen: (id: string) => void;
}) {
  return (
    <button
      type="button"
      className="flex w-full items-center justify-between gap-3 rounded-lg border p-4 text-left transition hover:bg-muted/40"
      onClick={() => onOpen(document.id)}
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <FileUp className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="font-medium">
            {document.mimeType.includes("pdf") ? "PDF prescription" : "Photo prescription"}
          </span>
          <PrescriptionTrustStatusBadge status={document.trustStatus} />
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Uploaded {format(new Date(document.createdAt), "PPp")}
        </p>
      </div>
      <span className="text-sm text-primary">View</span>
    </button>
  );
}

const PatientUploadedPrescriptionsView: React.FC = () => {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const documentId = searchParams.get("documentId");
  const showUpload = searchParams.get("action") === "upload";

  const listQuery = useQuery({
    queryKey: ["prescription-documents", "list"],
    queryFn: listPrescriptionDocuments,
    enabled: !documentId,
  });

  const openDocument = (id: string) => {
    const next = new URLSearchParams(searchParams);
    next.set("documentId", id);
    next.delete("action");
    setSearchParams(next, { replace: true });
  };

  const closeDocument = () => {
    const next = new URLSearchParams(searchParams);
    next.delete("documentId");
    setSearchParams(next, { replace: true });
  };

  const onUploaded = async (id: string) => {
    await queryClient.invalidateQueries({ queryKey: ["prescription-documents"] });
    const next = new URLSearchParams(searchParams);
    next.delete("action");
    next.set("documentId", id);
    setSearchParams(next, { replace: true });
  };

  if (documentId) {
    return <DocumentDetail documentId={documentId} onBack={closeDocument} />;
  }

  return (
    <div className="space-y-6" data-testid="patient-uploaded-prescriptions-view">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Uploaded prescriptions</h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Paper prescriptions you share with Mediloop. Each upload is stored
            unchanged with integrity tracking and optional doctor attestation.
          </p>
        </div>
        {!showUpload ? (
          <Button
            onClick={() => {
              const next = new URLSearchParams(searchParams);
              next.set("action", "upload");
              setSearchParams(next, { replace: true });
            }}
          >
            <Upload className="mr-2 h-4 w-4" />
            Upload a prescription
          </Button>
        ) : null}
      </div>

      {showUpload ? (
        <UploadPanel
          onUploaded={(id) => {
            void onUploaded(id);
          }}
        />
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Your uploads</CardTitle>
        </CardHeader>
        <CardContent>
          {listQuery.isLoading ? (
            <LoadingPanel label="Loading uploads…" />
          ) : listQuery.isError ? (
            <ErrorPanel error={listQuery.error} onRetry={() => listQuery.refetch()} />
          ) : (listQuery.data?.length ?? 0) === 0 ? (
            <EmptyState
              title="No uploaded prescriptions yet"
              description="Upload a photo or PDF of a paper prescription from a doctor outside Mediloop."
              action={
                !showUpload ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      const next = new URLSearchParams(searchParams);
                      next.set("action", "upload");
                      setSearchParams(next, { replace: true });
                    }}
                  >
                    Upload your first prescription
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-3">
              {listQuery.data?.map((doc) => (
                <DocumentListItem key={doc.id} document={doc} onOpen={openDocument} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default PatientUploadedPrescriptionsView;

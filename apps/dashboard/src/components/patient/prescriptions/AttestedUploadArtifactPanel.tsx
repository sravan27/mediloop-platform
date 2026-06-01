/**
 * Patient / pharmacy — digital attested copy card for uploaded prescriptions.
 */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Download, FileCheck2, Loader2, Printer } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AttestedUploadArtifactSummaryDocument } from "@/components/prescriptions/AttestedUploadArtifactSummaryDocument";
import {
  attestedUploadContentSourceLabel,
} from "@/lib/prescriptions/attestedUploadArtifact";
import {
  getAttestedUploadArtifact,
  PrescriptionDocumentsApiError,
  type ApiPrescriptionTrustEvent,
} from "@/services/prescriptionDocumentsApi";

const PRINT_ROOT_ID = "attested-upload-print";

export interface AttestedUploadArtifactPanelProps {
  documentId: string;
  trustStatus: string;
  trustEvents?: ApiPrescriptionTrustEvent[];
  /** When true, use compact pharmacy-oriented copy. */
  variant?: "patient" | "pharmacy";
}

function artifactBuildFailed(
  events: ApiPrescriptionTrustEvent[] | undefined,
): boolean {
  return Boolean(
    events?.some((e) => e.eventType === "ATTESTED_DIGITAL_ARTIFACT_FAILED"),
  );
}

export function AttestedUploadArtifactPanel({
  documentId,
  trustStatus,
  trustEvents,
  variant = "patient",
}: AttestedUploadArtifactPanelProps) {
  const [previewOpen, setPreviewOpen] = React.useState(false);
  const printRootId = `${PRINT_ROOT_ID}-${documentId}`;

  const showPanel =
    trustStatus === "DOCTOR_ATTESTED" || trustStatus === "PHARMACY_VERIFIED";

  const artifactQuery = useQuery({
    queryKey: ["prescription-documents", "attested-artifact", documentId],
    queryFn: () => getAttestedUploadArtifact(documentId),
    enabled: showPanel,
    retry: (count, error) => {
      if (
        error instanceof PrescriptionDocumentsApiError &&
        error.code === "attested_artifact_not_found"
      ) {
        return false;
      }
      return count < 2;
    },
    refetchInterval: (query) => {
      if (
        query.state.error instanceof PrescriptionDocumentsApiError &&
        query.state.error.code === "attested_artifact_not_found"
      ) {
        return 5000;
      }
      return false;
    },
  });

  if (!showPanel) return null;

  const buildFailed = artifactBuildFailed(trustEvents);
  const pending =
    artifactQuery.isError &&
    artifactQuery.error instanceof PrescriptionDocumentsApiError &&
    artifactQuery.error.code === "attested_artifact_not_found";

  function handlePrint() {
    window.print();
  }

  return (
    <>
      <style>{`
        @media screen {
          #${printRootId} {
            position: fixed;
            left: -10000px;
            top: 0;
            width: 210mm;
            z-index: -1;
          }
        }
        @media print {
          body * {
            visibility: hidden;
          }
          #${printRootId},
          #${printRootId} * {
            visibility: visible;
          }
          #${printRootId} {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
          }
        }
      `}</style>

      <Card data-testid="attested-upload-artifact-panel">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <FileCheck2 className="h-5 w-5 text-emerald-600" />
            Digital attested copy
          </CardTitle>
          <CardDescription>
            {variant === "pharmacy"
              ? "Structured summary after doctor attestation — informational only."
              : "Readable summary with verification QR after your doctor confirmed this upload."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {artifactQuery.isLoading ? (
            <div
              className="flex items-center gap-2 text-sm text-muted-foreground"
              data-testid="attested-artifact-loading"
            >
              <Loader2 className="h-4 w-4 animate-spin" />
              Preparing your digital attested copy…
            </div>
          ) : null}

          {pending && !buildFailed ? (
            <p
              className="text-sm text-muted-foreground"
              data-testid="attested-artifact-pending"
            >
              Your digital copy is being prepared. This usually takes a few
              seconds after doctor attestation.
            </p>
          ) : null}

          {buildFailed && !artifactQuery.data ? (
            <p
              className="text-sm text-amber-800"
              data-testid="attested-artifact-failed"
            >
              We could not generate the digital summary yet. Your attestation is
              still recorded — use the original scan below.
            </p>
          ) : null}

          {artifactQuery.data ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">
                  {attestedUploadContentSourceLabel(
                    artifactQuery.data.artifact.contentSource,
                  )}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  Created{" "}
                  {format(
                    new Date(artifactQuery.data.artifact.createdAt),
                    "PPp",
                  )}
                </span>
              </div>

              {previewOpen ? (
                <div className="overflow-x-auto rounded-md border bg-muted/20 p-4">
                  <AttestedUploadArtifactSummaryDocument
                    snapshot={artifactQuery.data.artifact.snapshot}
                    contentSource={artifactQuery.data.artifact.contentSource}
                    verificationUrl={artifactQuery.data.verificationUrl}
                    qrPayload={artifactQuery.data.qrPayload}
                    printRootId={printRootId}
                  />
                </div>
              ) : null}

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setPreviewOpen((v) => !v)}
                  data-testid="attested-artifact-toggle-preview"
                >
                  {previewOpen ? "Hide preview" : "Show preview"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handlePrint}
                  data-testid="attested-artifact-print"
                >
                  <Printer className="mr-2 h-4 w-4" />
                  Print / save as PDF
                </Button>
                {artifactQuery.data.pdfDownloadUrl ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    asChild
                    data-testid="attested-artifact-download-pdf"
                  >
                    <a
                      href={artifactQuery.data.pdfDownloadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Download className="mr-2 h-4 w-4" />
                      Download PDF
                    </a>
                  </Button>
                ) : null}
              </div>

              <p className="text-xs text-muted-foreground break-all">
                Verify: {artifactQuery.data.verificationUrl}
              </p>
            </>
          ) : null}
        </CardContent>
      </Card>

      {artifactQuery.data ? (
        <AttestedUploadArtifactSummaryDocument
          snapshot={artifactQuery.data.artifact.snapshot}
          contentSource={artifactQuery.data.artifact.contentSource}
          verificationUrl={artifactQuery.data.verificationUrl}
          qrPayload={artifactQuery.data.qrPayload}
          printRootId={printRootId}
        />
      ) : null}
    </>
  );
}

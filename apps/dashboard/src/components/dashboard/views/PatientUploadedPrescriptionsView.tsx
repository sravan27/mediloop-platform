import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { ArrowLeft, FileUp, Upload } from "lucide-react";
import { useSearchParams } from "react-router-dom";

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
import {
  completePrescriptionDocumentUpload,
  getPrescriptionDocument,
  listPrescriptionDocuments,
  presignPrescriptionDocumentUpload,
  PrescriptionDocumentsApiError,
  sha256HexFromFile,
  type ApiPrescriptionDocument,
} from "@/services/prescriptionDocumentsApi";
import { toast } from "@/components/ui/use-toast";

const ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";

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
  });

  if (isLoading) return <LoadingPanel label="Loading document…" />;
  if (isError) {
    return <ErrorPanel error={error} onRetry={() => refetch()} />;
  }
  if (!data) return null;

  const { document } = data;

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

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Trust timeline</CardTitle>
        </CardHeader>
        <CardContent>
          <PrescriptionTrustTimeline
            trustStatus={document.trustStatus}
            ocrStatus={document.ocrStatus}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Document integrity</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>
            <span className="text-muted-foreground">SHA-256: </span>
            <code className="break-all text-xs">{document.originalFileHash}</code>
          </p>
          <p className="text-muted-foreground">
            Ordonnance uploadée par le patient. La vérification finale reste
            sous responsabilité pharmaceutique.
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

      <Card className="border-dashed opacity-80" data-testid="doctor-attestation-panel">
        <CardHeader>
          <CardTitle className="text-lg">Doctor attestation</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          OCR extraction and doctor attestation will be available in upcoming
          releases. Your upload is stored with integrity protection today.
        </CardContent>
      </Card>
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
            unchanged with integrity tracking.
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

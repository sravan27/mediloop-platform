import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircle, CheckCircle2, ExternalLink, FileText, Loader2, ShieldCheck } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { MEDILOOP_API_BASE } from "@/lib/activeContext";

type TrustFlow = {
  providerId: string;
  requiresExternalSigning: boolean;
  signingEndpoint?: string | null;
  signingMode?: "sandbox_post" | "oauth_redirect";
  signingUrl?: string | null;
  signatureCompleted?: boolean;
  providerLabel: string;
};

type DocumentPreview = {
  mimeType: string;
  fileHash: string;
  viewUrl: string | null;
  documentViewPath: string;
  ocrExtract: {
    doctorName: string | null;
    doctorEmail: string | null;
    rpps: string | null;
    patientName: string | null;
  };
};

type AttestationDetails = {
  valid: boolean;
  status: string;
  doctorEmail: string;
  patientName: string;
  uploadedAt: string | null;
  expiresAt: string;
  attestedAt: string | null;
  declinedAt: string | null;
  trustFlow?: TrustFlow;
  documentPreview?: DocumentPreview | null;
};

function PrescriptionDocumentPreview({
  preview,
  token,
}: {
  preview: DocumentPreview;
  token: string;
}) {
  const openUrl =
    preview.viewUrl ??
    `${MEDILOOP_API_BASE}${preview.documentViewPath || `/api/prescriptions/attestations/document/${encodeURIComponent(token)}`}`;
  const isImage = preview.mimeType.startsWith("image/");
  const isPdf = preview.mimeType.includes("pdf");

  return (
    <div className="space-y-3 rounded-md border bg-muted/20 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium flex items-center gap-2">
          <FileText className="h-4 w-4 text-muted-foreground" />
          Uploaded prescription
        </p>
        <Button variant="outline" size="sm" asChild>
          <a href={openUrl} target="_blank" rel="noopener noreferrer">
            Open in new tab
            <ExternalLink className="ml-2 h-3.5 w-3.5" />
          </a>
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Review the document below before confirming whether you issued it.
      </p>
      {isImage && preview.viewUrl ? (
        <img
          src={preview.viewUrl}
          alt="Uploaded prescription"
          className="max-h-[420px] w-full rounded-md border object-contain bg-white"
        />
      ) : isPdf && preview.viewUrl ? (
        <iframe
          title="Uploaded prescription PDF"
          src={preview.viewUrl}
          className="h-[420px] w-full rounded-md border bg-white"
        />
      ) : (
        <p className="text-sm text-muted-foreground">
          Preview is not available in this browser. Use &quot;Open in new tab&quot; to view the file.
        </p>
      )}
      {preview.ocrExtract.doctorName ||
      preview.ocrExtract.doctorEmail ||
      preview.ocrExtract.rpps ? (
        <div className="rounded-md border border-dashed p-2 text-xs text-muted-foreground">
          <p className="font-medium text-foreground">OCR hints (informational)</p>
          {preview.ocrExtract.doctorName ? (
            <p>Doctor: {preview.ocrExtract.doctorName}</p>
          ) : null}
          {preview.ocrExtract.doctorEmail ? (
            <p>Email: {preview.ocrExtract.doctorEmail}</p>
          ) : null}
          {preview.ocrExtract.rpps ? <p>RPPS: {preview.ocrExtract.rpps}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

export default function PrescriptionAttestPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get("token");

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<AttestationDetails | null>(null);
  const [completed, setCompleted] = useState<"attested" | "declined" | null>(
    null,
  );
  const [signatureReady, setSignatureReady] = useState(false);
  const [signing, setSigning] = useState(false);

  useEffect(() => {
    const validate = async () => {
      if (!token) {
        setError("No attestation token provided");
        setLoading(false);
        return;
      }

      try {
        const res = await fetch(
          `${MEDILOOP_API_BASE}/api/prescriptions/attestations/validate/${encodeURIComponent(token)}`,
        );
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            typeof body?.error === "string"
              ? body.error
              : "Invalid or expired attestation link",
          );
        }
        setDetails(body as AttestationDetails);
        const trustFlow = body?.trustFlow as TrustFlow | undefined;
        if (!trustFlow?.requiresExternalSigning) {
          setSignatureReady(true);
        } else if (trustFlow.signatureCompleted) {
          setSignatureReady(true);
        } else if (
          searchParams.get("luxtrust_signed") === "1" ||
          searchParams.get("signaturit_signed") === "1"
        ) {
          setSignatureReady(true);
        }
        if (body.status === "attested") setCompleted("attested");
        if (body.status === "declined") setCompleted("declined");
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to validate link",
        );
      } finally {
        setLoading(false);
      }
    };

    void validate();
  }, [token, searchParams]);

  const runProviderSigning = async () => {
    if (!token || !details?.trustFlow) return;

    if (
      details.trustFlow.signingMode === "oauth_redirect" &&
      details.trustFlow.signingUrl
    ) {
      window.location.href = `${MEDILOOP_API_BASE}${details.trustFlow.signingUrl}`;
      return;
    }

    if (!details.trustFlow.signingEndpoint) return;
    setSigning(true);
    setError(null);
    try {
      const res = await fetch(`${MEDILOOP_API_BASE}${details.trustFlow.signingEndpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof body?.error === "string" ? body.error : "Signing failed",
        );
      }
      setSignatureReady(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Signing failed");
    } finally {
      setSigning(false);
    }
  };

  const submitAction = async (action: "attest" | "decline") => {
    if (!token) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(
        `${MEDILOOP_API_BASE}/api/prescriptions/attestations/${action}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        },
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof body?.error === "string" ? body.error : "Action failed",
        );
      }
      setCompleted(action === "attest" ? "attested" : "declined");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
        <Card className="w-full max-w-2xl">
          <CardContent className="flex flex-col items-center py-12">
            <Loader2 className="mb-4 h-10 w-10 animate-spin text-primary" />
            <p className="text-muted-foreground">Validating secure link…</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (error && !details) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
        <Card className="w-full max-w-lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-destructive">
              <AlertCircle className="h-5 w-5" />
              Link unavailable
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
            <Button variant="outline" onClick={() => navigate("/")}>
              Go to Mediloop
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (completed === "attested" || details?.status === "attested") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
        <Card className="w-full max-w-lg" data-testid="prescription-attest-success">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-emerald-700">
              <CheckCircle2 className="h-5 w-5" />
              Attestation recorded
            </CardTitle>
            <CardDescription>
              Thank you. Mediloop recorded your confirmation securely.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  if (completed === "declined" || details?.status === "declined") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
        <Card className="w-full max-w-lg">
          <CardHeader>
            <CardTitle>Response recorded</CardTitle>
            <CardDescription>
              You indicated that you did not issue this prescription. The patient
              has been notified.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <Card className="w-full max-w-2xl" data-testid="prescription-attest-form">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            Prescription attestation
          </CardTitle>
          <CardDescription>
            Confirm whether you issued the paper prescription uploaded by{" "}
            <strong>{details?.patientName}</strong>.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div className="rounded-md border bg-muted/40 p-3">
            <p>
              <span className="text-muted-foreground">Doctor email: </span>
              {details?.doctorEmail}
            </p>
            {details?.uploadedAt ? (
              <p className="mt-1">
                <span className="text-muted-foreground">Uploaded: </span>
                {new Date(details.uploadedAt).toLocaleString()}
              </p>
            ) : null}
          </div>

          {details?.documentPreview && token ? (
            <PrescriptionDocumentPreview
              preview={details.documentPreview}
              token={token}
            />
          ) : null}

          <p className="text-muted-foreground">
            Mediloop stores the original document unchanged. Your attestation
            helps the pharmacy understand provenance — it does not replace
            professional verification.
          </p>
          {details?.trustFlow?.requiresExternalSigning ? (
            <div className="rounded-md border border-dashed p-3 space-y-2">
              <p className="font-medium">{details.trustFlow.providerLabel}</p>
              <p className="text-muted-foreground text-xs">
                A qualified signature step is required before you can confirm
                this prescription.
              </p>
              <Button
                variant="secondary"
                size="sm"
                disabled={signing || signatureReady}
                onClick={() => void runProviderSigning()}
              >
                {signatureReady
                  ? "Signature completed"
                  : signing
                  ? "Signing…"
                  : `Sign with ${details.trustFlow.providerLabel}`}
              </Button>
            </div>
          ) : null}
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={submitting || !details?.valid || !signatureReady}
              onClick={() => void submitAction("attest")}
            >
              {submitting ? "Submitting…" : "I issued this prescription"}
            </Button>
            <Button
              variant="outline"
              disabled={submitting || !details?.valid}
              onClick={() => void submitAction("decline")}
            >
              I did not issue this prescription
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

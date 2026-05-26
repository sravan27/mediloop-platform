/**

 * Mediloop secured prescription (Level 2) — prescriber / patient detail.

 */



import * as React from "react";

import { useQuery, useQueryClient } from "@tanstack/react-query";

import { format } from "date-fns";

import { ShieldCheck } from "lucide-react";

import { toast } from "sonner";



import { Badge } from "@/components/ui/badge";

import { Button } from "@/components/ui/button";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import {

  listSecuredArtifacts,

  revokeSecuredArtifact,

  securePrescription,

  type ApiPrescription,

  type ApiSecuredArtifact,

} from "@/services/prescriptionsApi";

import { pageErrorMessage } from "@/lib/prescriptions/prescriptionErrorMessages";

import {

  officialSubmissionStatusLabel,

  securedArtifactStatusLabel,

  type PrescriptionSecurityLevel,

  type SecuredArtifactStatus,

} from "@/lib/prescriptions/securedPrescription";

import { SecuredPrescriptionConfirmationModal } from "./SecuredPrescriptionConfirmationModal";



function isPrescriber(role: string | null | undefined): boolean {

  return (

    role === "doctor" ||

    role === "veterinarian" ||

    role === "dentist" ||

    role === "midwife" ||

    role === "cabinet_owner" ||

    role === "doctor_owner" ||

    role === "superadmin"

  );

}



function formatDate(iso: string | null | undefined): string {

  if (!iso) return "—";

  try {

    return format(new Date(iso), "PP p");

  } catch {

    return iso;

  }

}



function latestCanonical(

  artifacts: ApiSecuredArtifact[] | undefined,

): ApiSecuredArtifact | null {

  if (!artifacts?.length) return null;

  const canonicals = artifacts.filter((a) => a.artifactType === "canonical_payload");

  if (!canonicals.length) return artifacts[artifacts.length - 1] ?? null;

  return canonicals.sort(

    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),

  )[0] ?? null;

}



export interface SecuredPrescriptionSectionProps {

  prescription: ApiPrescription;

  role: string | null | undefined;

  userId: string | undefined;

  onPrescriptionUpdated: (next: ApiPrescription) => void;

}



export function SecuredPrescriptionSection({

  prescription,

  role,

  userId,

  onPrescriptionUpdated,

}: SecuredPrescriptionSectionProps) {

  const qc = useQueryClient();

  const [confirmOpen, setConfirmOpen] = React.useState(false);

  const [busy, setBusy] = React.useState(false);

  const [error, setError] = React.useState<string | null>(null);

  const [verificationUrl, setVerificationUrl] = React.useState<string | null>(

    null,

  );



  const securityLevel: PrescriptionSecurityLevel =

    prescription.prescriptionSecurityLevel ?? "internal";



  const artifactsQuery = useQuery({

    queryKey: ["prescriptions", "secured-artifacts", prescription.id],

    queryFn: () => listSecuredArtifacts(prescription.id),

    enabled: securityLevel === "mediloop_secured",

  });



  const latest = latestCanonical(artifactsQuery.data?.artifacts);

  const showAuthorizedVerifyLink =

    isPrescriber(role) || role === "patient" || role === "user";



  const canCreate =

    isPrescriber(role) &&

    prescription.status === "signed" &&

    prescription.prescriberUserId === userId;



  const canRevoke =

    isPrescriber(role) &&

    securityLevel === "mediloop_secured" &&

    latest?.status === "valid" &&

    prescription.prescriberUserId === userId;



  if (

    prescription.status !== "signed" &&

    securityLevel !== "mediloop_secured"

  ) {

    return null;

  }



  async function handleSecure() {

    setBusy(true);

    setError(null);

    try {

      const result = await securePrescription(prescription.id);

      setVerificationUrl(result.verificationUrl);

      toast.success("Mediloop secured prescription created");

      setConfirmOpen(false);

      await qc.invalidateQueries({

        queryKey: ["prescriptions", "detail", prescription.id],

      });

      await qc.invalidateQueries({

        queryKey: ["prescriptions", "secured-artifacts", prescription.id],

      });

      onPrescriptionUpdated({

        ...prescription,

        prescriptionSecurityLevel: "mediloop_secured",

        jurisdiction: result.jurisdiction,

        officialSubmissionStatus: result.officialSubmissionStatus,

      });

    } catch (err) {

      setError(pageErrorMessage(err));

    } finally {

      setBusy(false);

    }

  }



  async function handleRevoke() {

    if (!latest) return;

    setBusy(true);

    setError(null);

    try {

      await revokeSecuredArtifact(prescription.id, latest.id);

      toast.success("Secured prescription revoked");

      await qc.invalidateQueries({

        queryKey: ["prescriptions", "secured-artifacts", prescription.id],

      });

    } catch (err) {

      setError(pageErrorMessage(err));

    } finally {

      setBusy(false);

    }

  }



  return (

    <Card data-testid="secured-prescription-section">

      <CardHeader className="flex flex-row items-center justify-between gap-2">

        <CardTitle className="text-base flex items-center gap-2">

          <ShieldCheck className="h-4 w-4 text-violet-700" />

          Mediloop secured layer

        </CardTitle>

        {securityLevel === "mediloop_secured" ? (

          <Badge

            variant="secondary"

            data-testid="secured-prescription-badge"

            className="bg-violet-100 text-violet-900"

          >

            Mediloop secured

          </Badge>

        ) : null}

      </CardHeader>

      <CardContent className="space-y-3 text-sm">

        <p className="text-muted-foreground">

          Level 2 — Mediloop-controlled secured prescription. Not an official

          national ePrescription.{" "}
          <span className="font-medium text-foreground">Optional</span> — you do
          not need this to start a recurring plan; use &quot;Start recurring
          plan&quot; on each medication line for renewals. Secured refills can be
          configured when creating the plan (inherit / required / off).
        </p>



        <div>

          <p className="font-medium">Official national status</p>

          <p

            className="text-muted-foreground"

            data-testid="official-submission-status-copy"

          >

            {officialSubmissionStatusLabel(

              prescription.officialSubmissionStatus,

              prescription.jurisdiction,

            )}

          </p>

        </div>



        {securityLevel === "mediloop_secured" && latest ? (

          <dl

            className="grid gap-2 rounded-md border bg-muted/30 p-3"

            data-testid="secured-artifact-status"

          >

            <div>

              <dt className="text-xs text-muted-foreground">Artifact status</dt>

              <dd

                className="font-medium"

                data-testid="secured-artifact-status-value"

              >

                {securedArtifactStatusLabel(latest.status as SecuredArtifactStatus)}

              </dd>

            </div>

            <div>

              <dt className="text-xs text-muted-foreground">Created</dt>

              <dd data-testid="secured-artifact-created-at">

                {formatDate(latest.createdAt)}

              </dd>

            </div>

            <div>

              <dt className="text-xs text-muted-foreground">Expires</dt>

              <dd data-testid="secured-artifact-expires-at">

                {formatDate(latest.expiresAt)}

              </dd>

            </div>

            {latest.hasSignedPdf ? (

              <div>

                <dt className="text-xs text-muted-foreground">Signed PDF</dt>

                <dd>On file</dd>

              </div>

            ) : (

              <p

                className="text-xs text-muted-foreground"

                data-testid="signed-pdf-placeholder"

              >

                Signed PDF not generated yet. Future releases may attach

                signed_pdf and a FHIR DocumentReference to this artifact set.

              </p>

            )}

          </dl>

        ) : null}



        {canCreate ? (

          <Button

            onClick={() => setConfirmOpen(true)}

            data-testid="cta-create-secured-prescription"

          >

            {securityLevel === "mediloop_secured"

              ? "Issue new secured version"

              : "Create Mediloop secured prescription"}

          </Button>

        ) : null}



        {canRevoke ? (

          <Button

            type="button"

            variant="destructive"

            size="sm"

            disabled={busy}

            data-testid="cta-revoke-secured-prescription"

            onClick={() => void handleRevoke()}

          >

            Revoke secured prescription

          </Button>

        ) : null}



        {securityLevel === "mediloop_secured" &&

        showAuthorizedVerifyLink &&

        verificationUrl ? (

          <div

            className="rounded-md border bg-muted/40 p-3"

            data-testid="secured-verification-link"

          >

            <p className="font-medium">Verification link</p>

            <p className="break-all text-xs text-muted-foreground">

              {verificationUrl}

            </p>

            <p className="mt-1 text-xs text-muted-foreground">

              Encode this URL in a Mediloop verification QR — not an official

              CPAM/CNS code.

            </p>

          </div>

        ) : null}



        {error ? (

          <p className="text-sm text-destructive" role="alert">

            {error}

          </p>

        ) : null}

      </CardContent>



      <SecuredPrescriptionConfirmationModal

        open={confirmOpen}

        submitting={busy}

        errorMessage={error}

        onClose={() => {

          setConfirmOpen(false);

          setError(null);

        }}

        onConfirm={handleSecure}

      />

    </Card>

  );

}



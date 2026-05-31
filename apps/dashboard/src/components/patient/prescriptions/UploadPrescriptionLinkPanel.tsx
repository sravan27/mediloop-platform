/**
 * Patient upload detail — link paper upload to a signed e-prescription.
 */

import * as React from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link2, Send } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RouteToPharmacyModal } from "@/components/prescriptions/RouteToPharmacyModal";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import {
  getMyPreferredPharmacy,
  listPrescriptions,
  routeToPharmacy,
} from "@/services/prescriptionsApi";
import {
  linkPrescriptionDocument,
  PrescriptionDocumentsApiError,
  type ApiLinkedPrescriptionSummary,
  type ApiPrescriptionDocument,
} from "@/services/prescriptionDocumentsApi";
import { pageErrorMessage } from "@/lib/prescriptions/prescriptionErrorMessages";
import {
  formatLinkedPrescriptionLabel,
  formatPrescriptionOptionLabel,
} from "@/lib/prescriptions/formatPrescriptionLabel";
import { toast } from "@/components/ui/use-toast";

const LINKABLE_STATUSES = new Set(["signed", "sent_to_pharmacy", "active"]);

export function UploadPrescriptionLinkPanel({
  document,
  linkedPrescription,
  onUpdated,
}: {
  document: ApiPrescriptionDocument;
  linkedPrescription: ApiLinkedPrescriptionSummary | null;
  onUpdated: () => void;
}) {
  const [selectedPrescriptionId, setSelectedPrescriptionId] = React.useState("");
  const [routeOpen, setRouteOpen] = React.useState(false);
  const [routeError, setRouteError] = React.useState<string | null>(null);
  const [routing, setRouting] = React.useState(false);

  const prescriptionsQuery = useQuery({
    queryKey: ["patient-prescriptions", "linkable"],
    queryFn: () => listPrescriptions({ limit: 50, status: "signed" }),
    enabled: !linkedPrescription,
  });

  const defaultPharmacyQuery = useQuery({
    queryKey: ["patient", "preferred-pharmacy"],
    queryFn: getMyPreferredPharmacy,
    enabled: routeOpen,
  });

  const linkMutation = useMutation({
    mutationFn: (prescriptionId: string) =>
      linkPrescriptionDocument(document.id, prescriptionId),
    onSuccess: () => {
      toast({
        title: "Upload linked",
        description:
          "Your paper upload is now associated with your e-prescription. The pharmacy will see it during preparation.",
      });
      onUpdated();
    },
    onError: (err) => {
      toast({
        variant: "destructive",
        title: "Could not link upload",
        description:
          err instanceof PrescriptionDocumentsApiError
            ? err.message
            : "Please try again.",
      });
    },
  });

  const linkableItems = (prescriptionsQuery.data?.items ?? []).filter((rx) =>
    LINKABLE_STATUSES.has(rx.status)
  );

  async function handleRoute(
    selection: { kind: "default" } | { kind: "override"; pharmacyTenantId: string },
  ) {
    const prescriptionId = linkedPrescription?.id ?? document.prescriptionId;
    if (!prescriptionId) return;
    setRouting(true);
    setRouteError(null);
    try {
      await routeToPharmacy(
        prescriptionId,
        selection.kind === "override"
          ? { pharmacyTenantId: selection.pharmacyTenantId }
          : {},
      );
      toast({
        title: "Sent to pharmacy",
        description: "Your prescription is in the pharmacy inbox.",
      });
      setRouteOpen(false);
      onUpdated();
    } catch (err) {
      setRouteError(pageErrorMessage(err));
    } finally {
      setRouting(false);
    }
  }

  return (
    <>
      <Card data-testid="upload-link-prescription-panel">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Link2 className="h-5 w-5 text-muted-foreground" />
            Pharmacy fulfilment
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          {document.trustStatus === "DOCTOR_ATTESTED" ? (
            <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-emerald-950">
              Doctor attested — you can send this upload to your pharmacy. The
              pharmacist will see that the prescriber confirmed issuance.
            </div>
          ) : null}
          {linkedPrescription ? (
            <div className="space-y-3">
              <p>
                Linked to{" "}
                <span className="font-medium">
                  {formatLinkedPrescriptionLabel(linkedPrescription)}
                </span>
              </p>
              {linkedPrescription.status === "signed" ? (
                <Button
                  size="sm"
                  onClick={() => {
                    setRouteError(null);
                    setRouteOpen(true);
                  }}
                  data-testid="route-linked-prescription"
                >
                  <Send className="mr-2 h-4 w-4" />
                  Send to pharmacy
                </Button>
              ) : (
                <p className="text-muted-foreground">
                  This prescription is already in the pharmacy workflow.
                </p>
              )}
            </div>
          ) : (
            <>
              <p className="text-muted-foreground">
                Link this upload to one of your signed e-prescriptions so your
                pharmacy sees the trust panel on the correct order.
              </p>
              {prescriptionsQuery.isLoading ? (
                <LoadingPanel label="Loading prescriptions…" />
              ) : linkableItems.length === 0 ? (
                <p className="text-muted-foreground">
                  No signed e-prescriptions available to link. If you only have
                  a paper prescription, your pharmacy can still review the latest
                  upload when you visit in person.
                </p>
              ) : (
                <div className="flex max-w-md flex-col gap-2">
                  <Label htmlFor="link-prescription-select">
                    Signed e-prescription
                  </Label>
                  <Select
                    value={selectedPrescriptionId}
                    onValueChange={setSelectedPrescriptionId}
                  >
                    <SelectTrigger id="link-prescription-select">
                      <SelectValue placeholder="Choose a prescription" />
                    </SelectTrigger>
                    <SelectContent>
                      {linkableItems.map((rx) => (
                        <SelectItem key={rx.id} value={rx.id}>
                          {formatPrescriptionOptionLabel(rx)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    size="sm"
                    disabled={!selectedPrescriptionId || linkMutation.isPending}
                    onClick={() =>
                      linkMutation.mutate(selectedPrescriptionId)
                    }
                    data-testid="confirm-link-prescription"
                  >
                    {linkMutation.isPending ? "Linking…" : "Link upload"}
                  </Button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <RouteToPharmacyModal
        open={routeOpen}
        submitting={routing}
        defaultPharmacy={defaultPharmacyQuery.data?.pharmacy ?? null}
        errorMessage={routeError}
        onClose={() => {
          if (!routing) {
            setRouteOpen(false);
            setRouteError(null);
          }
        }}
        onConfirm={handleRoute}
      />
    </>
  );
}

/**
 * PR3 — pharmacy transfer request queue (target pharmacy).
 */

import * as React from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";

import ProtectedRoute from "@/components/routing/ProtectedRoute";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import {
  acceptPharmacyTransferRequest,
  getPharmacyTransferRequest,
  listPharmacyTransferRequests,
  rejectPharmacyTransferRequest,
  type ApiPharmacyTransferRequest,
  type ApiTargetTransferRequestDetail,
} from "@/services/pharmacyApi";

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "PP p");
  } catch {
    return iso;
  }
}

function TransferRequestDetail({
  transferRequestId,
  onClose,
}: {
  transferRequestId: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [acting, setActing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const { data, isLoading, isError, error: loadError } = useQuery({
    queryKey: ["pharmacy", "transfer-request", transferRequestId],
    queryFn: () => getPharmacyTransferRequest(transferRequestId),
  });

  async function accept() {
    setActing(true);
    setError(null);
    try {
      await acceptPharmacyTransferRequest(transferRequestId);
      await queryClient.invalidateQueries({ queryKey: ["pharmacy", "transfer-requests"] });
      await queryClient.invalidateQueries({
        queryKey: ["pharmacy", "transfer-request", transferRequestId],
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not accept transfer.");
    } finally {
      setActing(false);
    }
  }

  async function reject() {
    setActing(true);
    setError(null);
    try {
      await rejectPharmacyTransferRequest(transferRequestId);
      await queryClient.invalidateQueries({ queryKey: ["pharmacy", "transfer-requests"] });
      await queryClient.invalidateQueries({
        queryKey: ["pharmacy", "transfer-request", transferRequestId],
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not reject transfer.");
    } finally {
      setActing(false);
    }
  }

  if (isLoading) return <LoadingPanel label="Loading transfer request…" />;
  if (isError) {
    return (
      <ErrorPanel
        message={loadError instanceof Error ? loadError.message : "Load failed"}
        onRetry={onClose}
      />
    );
  }

  const detail = data as ApiTargetTransferRequestDetail;
  const pending = detail.transferRequest.status === "sent_to_target_pharmacy";

  return (
    <Card data-testid="transfer-request-detail">
      <CardHeader>
        <CardTitle className="text-base">Transfer request</CardTitle>
        <p className="text-sm text-gray-600">
          Patient: {detail.patientDisplayName ?? "Patient"} · Status:{" "}
          {detail.transferRequest.status}
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-gray-700">
          Only the remaining transferred item(s) are shown below.
        </p>
        <ul className="space-y-2">
          {detail.transferredItems.map((item) => (
            <li
              key={item.prescriptionItemId}
              className="rounded border p-3 text-sm"
            >
              <p className="font-medium">{item.medicationName}</p>
              <p className="text-gray-600">
                Estimated stock: {item.estimatedAvailability ?? "unknown"}
              </p>
            </li>
          ))}
        </ul>
        {pending ? (
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={acting}
              onClick={() => void accept()}
              data-testid="accept-transfer-button"
            >
              Accept transfer
            </Button>
            <Button
              variant="outline"
              disabled={acting}
              onClick={() => void reject()}
              data-testid="reject-transfer-button"
            >
              Reject
            </Button>
          </div>
        ) : detail.transferRequest.targetInboxId ? (
          <Button asChild variant="outline">
            <Link
              to={`/pharmacy/prescriptions/${
                encodeURIComponent(detail.transferRequest.targetInboxId!)
              }/preparation`}
            >
              Open preparation
            </Link>
          </Button>
        ) : null}
        {error ? <p className="text-sm text-red-600">{error}</p> : null}
        <Button variant="ghost" onClick={onClose}>Close</Button>
      </CardContent>
    </Card>
  );
}

function PharmacyTransferRequestsInner() {
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["pharmacy", "transfer-requests"],
    queryFn: listPharmacyTransferRequests,
  });

  if (isLoading) return <LoadingPanel label="Loading transfer requests…" />;
  if (isError) {
    return (
      <ErrorPanel
        message={error instanceof Error ? error.message : "Load failed"}
        onRetry={() => void refetch()}
      />
    );
  }

  const items = data ?? [];

  return (
    <div className="space-y-6" data-testid="pharmacy-transfer-requests-page">
      <div>
        <h1 className="text-2xl font-semibold">Transfer requests</h1>
        <p className="text-sm text-gray-600 mt-1">
          Patient-confirmed transfers of remaining prescription items.
        </p>
      </div>

      {selectedId ? (
        <TransferRequestDetail
          transferRequestId={selectedId}
          onClose={() => setSelectedId(null)}
        />
      ) : null}

      {items.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-sm text-gray-600">
            No transfer requests yet.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            <ul className="divide-y">
              {items.map((row: ApiPharmacyTransferRequest) => (
                <li
                  key={row.id}
                  className="p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-medium text-sm">
                      Remaining items transfer · {row.status}
                    </p>
                    <p className="text-xs text-gray-600">
                      {formatDate(row.sentToTargetAt as string | undefined)}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setSelectedId(row.id)}
                  >
                    Review
                  </Button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

const PharmacyTransferRequestsPage = () => (
  <ProtectedRoute allowedRoles={["pharmacist", "pharmacy_owner"]}>
    <PharmacyTransferRequestsInner />
  </ProtectedRoute>
);

export default PharmacyTransferRequestsPage;

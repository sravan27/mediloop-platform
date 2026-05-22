/**
 * Safe manual actions for delivery operational detail.
 * Pickup/deliver always redirect to QR scan — no bypass.
 */

import * as React from "react";
import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ScanLine } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import {
  assignDeliveryOrder,
  markDeliveryFailed,
  markDeliveryInTransit,
  type ApiDeliveryOperationalDetail,
  type DeliveryFailureReason,
} from "@/services/deliveryApi";
import { useAuth } from "@/hooks/auth/useAuth";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

const FAILURE_OPTIONS: { value: DeliveryFailureReason; label: string }[] = [
  { value: "patient_absent", label: "Recipient absent" },
  { value: "address_issue", label: "Address issue" },
  { value: "package_damaged", label: "Package damaged" },
  { value: "refused", label: "Refused" },
  { value: "qr_missing", label: "QR missing" },
  { value: "other", label: "Other" },
];

export function DeliveryActionsPanel({
  deliveryId,
  data,
  onMutated,
}: {
  deliveryId: string;
  data: ApiDeliveryOperationalDetail;
  onMutated: () => void;
}) {
  const { userRole } = useAuth();
  const queryClient = useQueryClient();
  const [failureReason, setFailureReason] = React.useState<
    DeliveryFailureReason | ""
  >("");
  const [actionError, setActionError] = React.useState<unknown>(null);

  const role = userRole?.toLowerCase() ?? "";
  const canFail = role === "delivery_admin" || role === "delivery_dispatcher";

  const mutation = useMutation({
    mutationFn: async (
      action: "assign" | "in_transit" | "failed",
    ) => {
      if (action === "assign") return assignDeliveryOrder(deliveryId);
      if (action === "in_transit") return markDeliveryInTransit(deliveryId);
      if (!failureReason) {
        throw new PrescriptionsApiError(
          "Select a failure reason",
          400,
          "invalid_failure_reason",
        );
      }
      return markDeliveryFailed(deliveryId, failureReason);
    },
    onSuccess: () => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ["delivery-orders"] });
      void queryClient.invalidateQueries({
        queryKey: ["delivery-order", deliveryId],
      });
      onMutated();
    },
    onError: (err) => setActionError(err),
  });

  const showAssign =
    data.deliveryStatus === "pending_assignment" && data.packageStatus === "sealed";
  const showInTransit = data.deliveryStatus === "picked_up";
  const showScanPickup = data.scan.qrRequiredForPickup;
  const showScanDeliver = data.scan.qrRequiredForDeliver;
  const showFail =
    canFail &&
    ["assigned", "picked_up", "in_transit"].includes(data.deliveryStatus);

  if (
    !showAssign &&
    !showInTransit &&
    !showScanPickup &&
    !showScanDeliver &&
    !showFail
  ) {
    return null;
  }

  return (
    <Card data-testid="delivery-actions-panel">
      <CardHeader className="py-3">
        <CardTitle className="text-sm font-medium">Actions</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {actionError ? (
          <ErrorPanel
            error={actionError}
            onRetry={() => setActionError(null)}
          />
        ) : null}

        {showAssign ? (
          <Button
            type="button"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate("assign")}
          >
            Accept / assign to my team
          </Button>
        ) : null}

        {showInTransit ? (
          <Button
            type="button"
            variant="secondary"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate("in_transit")}
          >
            Mark in transit
          </Button>
        ) : null}

        {(showScanPickup || showScanDeliver) ? (
          <Button type="button" variant="outline" asChild>
            <Link to="/delivery/scan">
              <ScanLine className="mr-2 h-4 w-4" />
              Open QR scan tool
            </Link>
          </Button>
        ) : null}

        {showFail ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Select
              value={failureReason}
              onValueChange={(v) =>
                setFailureReason(v as DeliveryFailureReason)}
            >
              <SelectTrigger className="sm:flex-1">
                <SelectValue placeholder="Failure reason" />
              </SelectTrigger>
              <SelectContent>
                {FAILURE_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              type="button"
              variant="destructive"
              disabled={mutation.isPending || !failureReason}
              onClick={() => mutation.mutate("failed")}
            >
              Mark unable to deliver
            </Button>
          </div>
        ) : null}

        {(showScanPickup || showScanDeliver) ? (
          <p className="text-xs text-muted-foreground">
            Pharmacy pickup and doorstep handover require a valid delivery QR
            scan. Manual confirmation is not available in the dashboard.
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

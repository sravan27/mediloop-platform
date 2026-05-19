/**
 * Supplier portal — purchase order detail + fulfil actions (Track A P3).
 */

import * as React from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";

import { SupplierOrderDetailPanel } from "@/components/supplier/SupplierOrderDetailPanel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import {
  canAcknowledgeSupplierOrder,
  canCancelSupplierOrder,
  canShipSupplierOrder,
} from "@/lib/supplier/supplierOrderActions";
import {
  acknowledgeSupplierPortalOrder,
  cancelSupplierPortalOrder,
  getSupplierPortalOrder,
  shipSupplierPortalOrder,
} from "@/services/supplierApi";
import { SupplierInactiveWorkspaceBanner } from "@/components/supplier/SupplierInactiveWorkspaceBanner";
import { isSupplierInactiveWorkspaceCode } from "@/lib/supplier/supplierInactiveWorkspace";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

function mapActionError(e: unknown): string {
  if (e instanceof PrescriptionsApiError) {
    if (e.code === "invalid_supplier_order_status") {
      return "This action is not allowed for the current order status.";
    }
    if (e.code === "supplier_order_not_found") {
      return "Order not found or not assigned to your supplier workspace.";
    }
    if (isSupplierInactiveWorkspaceCode(e.code)) {
      return "Your supplier workspace is not active.";
    }
    return e.message;
  }
  return "Something went wrong. Please try again.";
}

function SupplierOrderDetailInner() {
  const { orderId } = useParams<{ orderId: string }>();
  const queryClient = useQueryClient();
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [shipOpen, setShipOpen] = React.useState(false);
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [carrier, setCarrier] = React.useState("");
  const [trackingNumber, setTrackingNumber] = React.useState("");

  const detailQuery = useQuery({
    queryKey: ["supplier-portal-order-detail", orderId],
    queryFn: () => getSupplierPortalOrder(orderId!),
    enabled: Boolean(orderId),
  });

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ["supplier-portal-orders"] });
    await queryClient.invalidateQueries({
      queryKey: ["supplier-portal-order-detail", orderId],
    });
  };

  const acknowledgeMutation = useMutation({
    mutationFn: () => acknowledgeSupplierPortalOrder(orderId!),
    onSuccess: async () => {
      setActionError(null);
      await invalidate();
    },
    onError: (e) => setActionError(mapActionError(e)),
  });

  const shipMutation = useMutation({
    mutationFn: () =>
      shipSupplierPortalOrder(orderId!, {
        carrier: carrier.trim() || undefined,
        trackingNumber: trackingNumber.trim() || undefined,
      }),
    onSuccess: async () => {
      setShipOpen(false);
      setActionError(null);
      await invalidate();
    },
    onError: (e) => setActionError(mapActionError(e)),
  });

  const cancelMutation = useMutation({
    mutationFn: () => cancelSupplierPortalOrder(orderId!),
    onSuccess: async () => {
      setCancelOpen(false);
      setActionError(null);
      await invalidate();
    },
    onError: (e) => setActionError(mapActionError(e)),
  });

  const detail = detailQuery.data;
  const inactive =
    detailQuery.error instanceof PrescriptionsApiError &&
    isSupplierInactiveWorkspaceCode(detailQuery.error.code);

  const showAcknowledge = detail && canAcknowledgeSupplierOrder(detail);
  const showShip = detail && canShipSupplierOrder(detail);
  const showCancel = detail && canCancelSupplierOrder(detail);

  return (
    <div className="space-y-4" data-testid="supplier-order-detail-page">
      <Button variant="ghost" size="sm" className="-ml-2 w-fit" asChild>
        <Link to="/supplier/orders">
          <ArrowLeft className="mr-1 h-4 w-4" aria-hidden />
          Back to orders
        </Link>
      </Button>

      {inactive && <SupplierInactiveWorkspaceBanner />}

      {detailQuery.isLoading && <LoadingPanel label="Loading order…" />}
      {detailQuery.isError && !inactive && (
        <ErrorPanel
          message={mapActionError(detailQuery.error)}
          onRetry={() => detailQuery.refetch()}
        />
      )}

      {detail && (
        <>
          {actionError && (
            <div
              className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
              data-testid="supplier-action-error"
              role="alert"
            >
              {actionError}
            </div>
          )}

          <div
            className="flex flex-wrap gap-2"
            data-testid="supplier-order-actions"
          >
            {showAcknowledge && (
              <Button
                data-testid="supplier-action-acknowledge"
                disabled={acknowledgeMutation.isPending}
                onClick={() => acknowledgeMutation.mutate()}
              >
                Acknowledge order
              </Button>
            )}
            {showShip && (
              <Button
                data-testid="supplier-action-ship"
                variant="secondary"
                onClick={() => setShipOpen(true)}
              >
                Mark shipped
              </Button>
            )}
            {showCancel && (
              <Button
                data-testid="supplier-action-cancel"
                variant="outline"
                onClick={() => setCancelOpen(true)}
              >
                Cancel order
              </Button>
            )}
          </div>

          <SupplierOrderDetailPanel detail={detail} />
        </>
      )}

      <Dialog open={shipOpen} onOpenChange={setShipOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ship order</DialogTitle>
            <DialogDescription>
              Optional carrier and tracking details are shared with the pharmacy
              in the sanitized order record.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-2">
              <Label htmlFor="ship-carrier">Carrier (optional)</Label>
              <Input
                id="ship-carrier"
                value={carrier}
                onChange={(e) => setCarrier(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ship-tracking">Tracking number (optional)</Label>
              <Input
                id="ship-tracking"
                value={trackingNumber}
                onChange={(e) => setTrackingNumber(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShipOpen(false)}>
              Close
            </Button>
            <Button
              disabled={shipMutation.isPending}
              onClick={() => shipMutation.mutate()}
            >
              Confirm shipment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel purchase order?</DialogTitle>
            <DialogDescription>
              This cancels the order before the pharmacy has received goods.
              This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelOpen(false)}>
              Keep order
            </Button>
            <Button
              variant="destructive"
              data-testid="supplier-cancel-confirm"
              disabled={cancelMutation.isPending}
              onClick={() => cancelMutation.mutate()}
            >
              Cancel order
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default SupplierOrderDetailInner;

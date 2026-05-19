/**
 * Inventory PR C — reorder proposals (read; owner approve/reject).
 */

import * as React from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";

import ProtectedRoute from "@/components/routing/ProtectedRoute";
import PharmacistLayout from "@/components/layout/PharmacistLayout";
import { useAuth } from "@/hooks/auth/useAuth";
import { usePharmacyOperationalApi } from "@/hooks/auth/useWorkspaceContext";
import { usePharmacyWorkspaceQueryScope } from "@/hooks/auth/useAutoPharmacyOperationalWorkspace";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/prescriptions/EmptyState";
import { ErrorPanel } from "@/components/prescriptions/ErrorPanel";
import { LoadingPanel } from "@/components/prescriptions/LoadingPanel";
import {
  approveReorderProposal,
  listReorderProposals,
  rejectReorderProposal,
  type ApiReorderProposalListItem,
  type ReorderProposalStatus,
} from "@/services/pharmacySupplierApi";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

const STATUS_OPTIONS: { value: ReorderProposalStatus | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "ordered", label: "Ordered" },
  { value: "rejected", label: "Rejected" },
  { value: "approved", label: "Approved" },
];

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "PP p");
  } catch {
    return iso;
  }
}

function ProposalStatusBadge({ status }: { status: ReorderProposalStatus }) {
  const tone =
    status === "pending"
      ? "bg-amber-100 text-amber-900"
      : status === "ordered"
      ? "bg-emerald-100 text-emerald-900"
      : status === "rejected"
      ? "bg-red-100 text-red-900"
      : "bg-slate-100 text-slate-800";
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>
      {status.replace("_", " ")}
    </span>
  );
}

function PharmacyReorderProposalsInner() {
  const {
    enabled: pharmacyApiEnabled,
    bootstrapping,
    needsPharmacyWorkspace,
  } = usePharmacyOperationalApi();
  const workspaceScope = usePharmacyWorkspaceQueryScope();
  const { userRole } = useAuth();
  const canApprove = userRole === "pharmacy_owner" || userRole === "superadmin";
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [rejectTarget, setRejectTarget] =
    React.useState<ApiReorderProposalListItem | null>(null);
  const [rejectReason, setRejectReason] = React.useState("");
  const [actionError, setActionError] = React.useState<string | null>(null);

  const statusParam = searchParams.get("status") ?? "pending";
  const status: ReorderProposalStatus | "all" =
    STATUS_OPTIONS.some((o) => o.value === statusParam)
      ? (statusParam as ReorderProposalStatus | "all")
      : "pending";

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["pharmacy-reorder-proposals", workspaceScope?.tenantId, status],
    queryFn: () =>
      listReorderProposals({
        status: status === "all" ? undefined : status,
        limit: 100,
      }),
    enabled: pharmacyApiEnabled,
  });

  const approveMutation = useMutation({
    mutationFn: (proposalId: string) => approveReorderProposal(proposalId),
    onSuccess: async () => {
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ["pharmacy-reorder-proposals"] });
      await queryClient.invalidateQueries({ queryKey: ["pharmacy-supplier-orders"] });
    },
    onError: (e: unknown) => {
      setActionError(
        e instanceof PrescriptionsApiError ? e.message : "Could not approve proposal.",
      );
    },
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      rejectReorderProposal(id, { rejectionReason: reason }),
    onSuccess: async () => {
      setRejectTarget(null);
      setRejectReason("");
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ["pharmacy-reorder-proposals"] });
    },
    onError: (e: unknown) => {
      setActionError(
        e instanceof PrescriptionsApiError ? e.message : "Could not reject proposal.",
      );
    },
  });

  const items = data?.items ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Reorder proposals</h1>
          <p className="text-sm text-muted-foreground">
            Low-stock reorder suggestions for your pharmacy. Pharmacists can
            review; only the pharmacy owner can approve or reject and create
            supplier orders.
          </p>
        </div>
        <Button variant="outline" asChild>
          <Link to="/pharmacy/supplier-orders">Supplier orders</Link>
        </Button>
      </div>

      {!canApprove && (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          You have read-only access. Ask your pharmacy owner to approve or
          reject proposals.
        </p>
      )}

      {actionError && (
        <ErrorPanel message={actionError} onRetry={() => setActionError(null)} />
      )}

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4">
          <CardTitle className="text-base">Proposals</CardTitle>
          <div className="w-48">
            <Label className="sr-only">Status</Label>
            <Select
              value={status}
              onValueChange={(v) => {
                const next = new URLSearchParams(searchParams);
                if (v === "all") next.delete("status");
                else next.set("status", v);
                setSearchParams(next, { replace: true });
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {bootstrapping && <LoadingPanel label="Loading proposals…" />}
          {needsPharmacyWorkspace && (
            <ErrorPanel
              title="Pharmacy workspace required"
              message="Select your pharmacy in the workspace switcher at the top of the page, then try again."
            />
          )}
          {pharmacyApiEnabled && isLoading && (
            <LoadingPanel label="Loading proposals…" />
          )}
          {isError && (
            <ErrorPanel
              title="Couldn't load reorder proposals."
              error={error}
              onRetry={() => refetch()}
            />
          )}
          {pharmacyApiEnabled && !isLoading && !isError && items.length === 0 && (
            <EmptyState
              title="No proposals"
              description="There are no reorder proposals for this filter."
            />
          )}
          {pharmacyApiEnabled && !isLoading && !isError && items.length > 0 && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Medication</TableHead>
                  <TableHead>B2B catalogue</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Created</TableHead>
                  {canApprove && <TableHead className="text-right">Actions</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <div className="font-medium">{row.medicationName}</div>
                      <div className="text-xs text-muted-foreground">
                        {row.medicationCodeSystem} · {row.medicationCode}
                      </div>
                    </TableCell>
                    <TableCell>
                      {row.linkedCatalogProduct ? (
                        <div className="text-sm">
                          <div className="font-medium">
                            {row.linkedCatalogProduct.displayName}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {row.linkedCatalogProduct.supplierTradingName ??
                              row.linkedCatalogProduct.supplierLegalName}
                            {" · "}
                            {row.linkedCatalogProduct.supplierSku}
                            {" · "}
                            {row.linkedCatalogProduct.unitPrice}{" "}
                            {row.linkedCatalogProduct.currency}
                          </div>
                        </div>
                      ) : (
                        <span
                          className="text-xs text-amber-800"
                          data-testid="proposal-manual-matching"
                        >
                          Manual matching required
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.suggestedQuantity}
                    </TableCell>
                    <TableCell className="max-w-xs truncate" title={row.reason}>
                      {row.reason}
                    </TableCell>
                    <TableCell>
                      <ProposalStatusBadge status={row.status} />
                    </TableCell>
                    <TableCell>{formatDate(row.createdAt)}</TableCell>
                    {canApprove && (
                      <TableCell className="text-right space-x-2">
                        {row.status === "pending" ? (
                          <>
                            <Button
                              size="sm"
                              disabled={approveMutation.isPending}
                              onClick={() => approveMutation.mutate(row.id)}
                            >
                              Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setRejectTarget(row);
                                setRejectReason("");
                              }}
                            >
                              Reject
                            </Button>
                          </>
                        ) : row.resultingSupplierOrderId ? (
                          <Button size="sm" variant="ghost" asChild>
                            <Link
                              to={`/pharmacy/supplier-orders?orderId=${
                                encodeURIComponent(row.resultingSupplierOrderId)
                              }`}
                            >
                              View order
                            </Link>
                          </Button>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={rejectTarget != null}
        onOpenChange={(open) => !open && setRejectTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject proposal</DialogTitle>
            <DialogDescription>
              {rejectTarget?.medicationName} — explain why this reorder is not
              needed (required for audit).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="reject-reason">Reason</Label>
            <Input
              id="reject-reason"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. alternate supplier delivery already scheduled"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={
                rejectReason.trim().length < 3 || rejectMutation.isPending
              }
              onClick={() => {
                if (!rejectTarget) return;
                rejectMutation.mutate({
                  id: rejectTarget.id,
                  reason: rejectReason.trim(),
                });
              }}
            >
              Reject
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function PharmacyReorderProposalsPage() {
  return (
    <ProtectedRoute
      allowedRoles={["pharmacist", "pharmacy_owner", "superadmin"]}
    >
      <PharmacistLayout>
        <PharmacyReorderProposalsInner />
      </PharmacistLayout>
    </ProtectedRoute>
  );
}

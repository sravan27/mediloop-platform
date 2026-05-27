import { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  createTenantForSupplierApplication,
  getSuperadminSupplierApplication,
  transitionSuperadminSupplierApplication,
} from "@/services/superadminSupplierApplicationsApi";

export default function SupplierApplicationDetailPage() {
  const { id = "" } = useParams();
  const queryClient = useQueryClient();
  const [reviewNote, setReviewNote] = useState("");

  const query = useQuery({
    queryKey: ["superadmin", "supplier-applications", id],
    queryFn: () => getSuperadminSupplierApplication(id),
    enabled: Boolean(id),
  });

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["superadmin", "supplier-applications"] });
    await queryClient.invalidateQueries({ queryKey: ["superadmin", "supplier-applications", id] });
  };

  const transition = useMutation({
    mutationFn: async (action: "mark-under-review" | "request-more-info" | "approve" | "reject") =>
      transitionSuperadminSupplierApplication(id, action, reviewNote || undefined),
    onSuccess: refresh,
  });

  const createTenant = useMutation({
    mutationFn: async () => createTenantForSupplierApplication(id),
    onSuccess: refresh,
  });

  const item = useMemo(() => query.data, [query.data]);
  const canCreateTenant = item?.status === "approved" || item?.status === "tenant_created";

  if (query.isLoading) return <div className="container py-8">Loading...</div>;
  if (!item) return <div className="container py-8">Application not found.</div>;

  return (
    <div className="container py-8 space-y-4">
      <h1 className="text-2xl font-semibold">Supplier Application</h1>
      <Card>
        <CardHeader><CardTitle>{item.companyName}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p><strong>Status:</strong> {item.status}</p>
          <p><strong>Legal name:</strong> {item.legalName}</p>
          <p><strong>Country:</strong> {item.country}</p>
          <p><strong>Contact:</strong> {item.contactName} ({item.contactEmail})</p>
          <p><strong>Phone:</strong> {item.contactPhone}</p>
          <p><strong>Categories:</strong> {(item.productCategories ?? []).join(", ") || "n/a"}</p>
          <p><strong>Message:</strong> {item.message || "n/a"}</p>
          <p><strong>Review note:</strong> {item.reviewNote || "n/a"}</p>
          <p><strong>Created supplier tenant:</strong> {item.createdSupplierTenantId || "not created"}</p>
          <p><strong>Pending admin invite:</strong> {item.pendingAdminInviteEmail || "none"}</p>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Review actions</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="reviewNote">Review note</Label>
            <Input id="reviewNote" value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => transition.mutate("mark-under-review")}>Mark under review</Button>
            <Button variant="secondary" onClick={() => transition.mutate("request-more-info")}>Request more info</Button>
            <Button variant="default" onClick={() => transition.mutate("approve")}>Approve</Button>
            <Button variant="destructive" onClick={() => transition.mutate("reject")}>Reject</Button>
            {canCreateTenant && (
              <Button
                data-testid="create-supplier-tenant"
                variant="outline"
                onClick={() => createTenant.mutate()}
              >
                Create supplier tenant
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

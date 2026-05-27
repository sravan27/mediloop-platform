import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  listSuperadminSupplierApplications,
  type SupplierApplicationStatus,
} from "@/services/superadminSupplierApplicationsApi";

const STATUS_LABELS: Record<SupplierApplicationStatus, string> = {
  submitted: "Submitted",
  under_review: "Under review",
  needs_more_info: "Needs more info",
  approved: "Approved",
  rejected: "Rejected",
  tenant_created: "Tenant created",
  onboarded: "Onboarded",
  suspended: "Suspended",
};

export default function SupplierApplicationsPage() {
  const query = useQuery({
    queryKey: ["superadmin", "supplier-applications"],
    queryFn: listSuperadminSupplierApplications,
  });

  const items = useMemo(() => query.data ?? [], [query.data]);

  return (
    <div className="container py-8 space-y-4">
      <h1 className="text-2xl font-semibold">Supplier Applications</h1>
      <Card>
        <CardHeader>
          <CardTitle>Pending and reviewed applications</CardTitle>
        </CardHeader>
        <CardContent>
          {query.isLoading && <p className="text-sm text-muted-foreground">Loading...</p>}
          {!query.isLoading && items.length === 0 && (
            <p className="text-sm text-muted-foreground">No supplier applications yet.</p>
          )}
          <div className="space-y-3">
            {items.map((item) => (
              <Link
                to={`/superadmin/supplier-applications/${item.id}`}
                key={item.id}
                className="block rounded border p-3 hover:bg-muted/40"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-medium">{item.companyName}</p>
                    <p className="text-sm text-muted-foreground">{item.contactEmail} · {item.country}</p>
                  </div>
                  <div className="text-right space-y-1">
                    <Badge variant="outline">{STATUS_LABELS[item.status]}</Badge>
                    <p className="text-xs text-muted-foreground">{new Date(item.createdAt).toLocaleDateString()}</p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

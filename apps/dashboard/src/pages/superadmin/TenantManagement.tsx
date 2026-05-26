import { useAuth } from "@/hooks/auth/useAuth";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TenantManagement as TenantManagementComponent } from "@/components/admin/TenantManagement";
import { Skeleton } from "@/components/ui/skeleton";

const TenantManagement = () => {
  const { profile, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="container max-w-6xl px-4 py-6 space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!profile || profile.role !== "superadmin") {
    return (
      <div className="container max-w-6xl px-4 py-6">
        <Card>
          <CardHeader>
            <CardTitle>Access Denied</CardTitle>
            <CardDescription>Superadmin access required.</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="container max-w-6xl px-4 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Tenant management</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Provision and manage platform tenants.
        </p>
      </div>
      <TenantManagementComponent />
    </div>
  );
};

export default TenantManagement;

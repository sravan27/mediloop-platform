import { Toaster } from "@/components/ui/toaster";
import { AdminTabs } from "@/components/admin/tabs/AdminTabs";
import { useAdminData } from "@/hooks/admin/useAdminData";
import { useAuth } from "@/hooks/auth/useAuth";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const legacySupabaseAdminTabs =
  import.meta.env.VITE_SUPABASE_ADMIN_TABS === "true";

const AdminSettings = () => {
  const { profile, isLoading: authLoading } = useAuth();
  const { users, isLoading: adminDataLoading, updateUserRole } = useAdminData(
    profile,
  );

  if (authLoading) {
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
        <h1 className="text-2xl font-semibold tracking-tight">Admin settings</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Platform configuration and user administration.
        </p>
      </div>
      {adminDataLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : (
        <AdminTabs
          tabBasePath="/admin-settings"
          legacySupabaseAdminTabs={legacySupabaseAdminTabs}
          users={users}
          isLoading={adminDataLoading}
          updateUserRole={updateUserRole}
        />
      )}
      <Toaster />
    </div>
  );
};

export default AdminSettings;

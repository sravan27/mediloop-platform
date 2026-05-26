import { useSearchParams } from "react-router-dom";
import ProfileView from "@/components/dashboard/views/ProfileView";

export default function SuperAdminProfilePage() {
  const [searchParams] = useSearchParams();
  const tab = searchParams.get("tab") ?? "personal";

  return (
    <div className="container max-w-5xl px-4 py-6">
      <ProfileView activeTab={tab} userRole="superadmin" />
    </div>
  );
}

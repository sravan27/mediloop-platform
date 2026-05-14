
import { useEffect } from "react";
import PatientLayout from "@/components/layout/PatientLayout";
import ProfileComponent from "@/components/settings/Profile";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/auth/useAuth";
import { getDashboardRouteByRole } from "@/utils/auth/getDashboardRouteByRole";
import { isPharmacistLikeRole } from "@/utils/auth/professionalRoles";

const Profile = () => {
  const { profile, isLoading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (
      !isLoading &&
      (profile?.role === "superadmin" || isPharmacistLikeRole(profile?.role))
    ) {
      navigate(getDashboardRouteByRole(profile?.role));
    }
  }, [profile, isLoading, navigate]);

  // Don't render for superadmin or pharmacy roles
  if (
    isLoading ||
    profile?.role === "superadmin" ||
    isPharmacistLikeRole(profile?.role)
  ) {
    return null;
  }

  return (
    <PatientLayout>
      <div className="container py-6">
        <h1 className="text-2xl font-bold mb-6">Account Settings</h1>
        <ProfileComponent />
      </div>
    </PatientLayout>
  );
};

export default Profile;

import { useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/auth/useAuth";
import { profileSubItems } from "@/components/sidebar/config/sidebarNavItems";
import { isPharmacistLikeRole } from "@/utils/auth/professionalRoles";

export const useSidebarItems = () => {
  const { userRole } = useAuth();
  const location = useLocation();

  const getFilteredProfileSubItems = () => {
    // For doctors, show all profile items except pharmacy-specific ones and patient-specific ones
    if (userRole === 'doctor') {
      return profileSubItems.filter(item => 
        !['Default Pharmacy', 'My Doctor'].includes(item.label)
      );
    }
    
    // For pharmacists (including pharmacy owners), show all profile items except doctor-specific ones and patient-specific ones
    if (isPharmacistLikeRole(userRole)) {
      return profileSubItems.filter(item =>
        !['Workplace', 'Default Pharmacy', 'My Doctor'].includes(item.label),
      ).map((item) =>
        item.path.startsWith("/dashboard?view=profile")
          ? { ...item, path: item.path.replace("?view=profile", "?view=pharmacy&section=profile") }
          : item,
      );
    }
    
    // For patients, include personal details, addresses, next of kin, default pharmacy, and my doctor
    return profileSubItems.filter(item => 
      !['Stamp & Signature', 'Workplace', 'Qualifications'].includes(item.label)
    );
  };

  const showConsultationsMenu = !isPharmacistLikeRole(userRole);
  const showPrescriptionsMenu =
    userRole === "patient" ||
    userRole === "doctor" ||
    isPharmacistLikeRole(userRole);

  const isLinkActive = (path: string) => {
    if (path === '/dashboard') {
      return location.pathname === '/dashboard' && !location.search;
    }
    if (path === '/account') {
      return location.pathname === '/account';
    }
    return location.pathname.includes(path);
  };

  return {
    getFilteredProfileSubItems,
    showConsultationsMenu,
    showPrescriptionsMenu,
    isLinkActive
  };
};

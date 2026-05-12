
import React from "react";
import UserAvatar from "@/components/user-menu/UserAvatar";
import { useAuth } from "@/hooks/auth/useAuth";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ChevronDown, User, Settings, LogOut, CreditCard, Rocket, Home, Gift } from "lucide-react";
import { UserProfile } from "@/types/user";
import { formatUserRoleLabel } from "@/utils/formatUserRoleLabel";

interface SidebarUserMenuProps {
  profile?: UserProfile | null;
  userRole?: string | null;
  fileInputRef?: React.RefObject<HTMLInputElement>;
  handleAvatarClick?: () => void;
  handleLogout?: () => void;
  handleFileChange?: (event: React.ChangeEvent<HTMLInputElement>) => void;
  navigateToProfile?: () => void;
  navigateToAccount?: () => void;
  navigateToBilling?: () => void;
  navigateToUpgrade?: () => void;
  navigateToPharmacyProfile?: () => void;
  navigateToDoctorProfile?: () => void;
  navigateToPharmacyDashboard?: () => void;
  navigateToReferral?: () => void;
}

const SidebarUserMenu: React.FC<SidebarUserMenuProps> = ({
  profile,
  userRole,
  fileInputRef,
  handleAvatarClick,
  handleLogout,
  handleFileChange,
  navigateToProfile,
  navigateToAccount,
  navigateToBilling,
  navigateToUpgrade,
  navigateToPharmacyProfile,
  navigateToDoctorProfile,
  navigateToPharmacyDashboard,
  navigateToReferral,
}) => {
  const { user } = useAuth();
  const showSelfPresence =
    Boolean(profile?.id && user?.id && profile.id === user.id);

  const roleKey = (userRole ?? profile?.role ?? "").toLowerCase();
  /** Personal headshot (Recoil) only for patient sidebar; doctors/pharmacists use cabinet / pharmacy logo from profile. */
  const sidebarPersonalPhoto =
    roleKey === "patient" || roleKey === "user";

  return (
    <div className="mt-auto border-t p-4">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button className="flex items-center justify-between w-full rounded-md px-2 py-2 hover:bg-accent">
            <div className="relative flex items-center">
              <UserAvatar
                userProfile={profile ?? undefined}
                size="sm"
                isSquare={!sidebarPersonalPhoto}
                showStatus={showSelfPresence}
                canUpload={sidebarPersonalPhoto && Boolean(handleAvatarClick)}
                onAvatarClick={
                  sidebarPersonalPhoto && handleAvatarClick
                    ? (e) => {
                      e.stopPropagation();
                      handleAvatarClick();
                    }
                    : undefined
                }
              />
              <div className="ml-2 text-left">
                <p className="text-sm font-medium">{profile?.full_name || profile?.email || "User"}</p>
                <p className="text-xs text-muted-foreground">{formatUserRoleLabel(userRole ?? profile?.role)}</p>
              </div>
            </div>
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          </button>
        </DropdownMenuTrigger>
        
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel>My Account</DropdownMenuLabel>
          <DropdownMenuSeparator />
          
          {/* Go to User Profile */}
          {navigateToProfile && (
            <DropdownMenuItem className="cursor-pointer" onClick={navigateToProfile}>
              <User className="mr-2 h-4 w-4" />
              <span>Profile</span>
            </DropdownMenuItem>
          )}
          
          {/* Go to Account Settings */}
          {navigateToAccount && (
            <DropdownMenuItem className="cursor-pointer" onClick={navigateToAccount}>
              <Settings className="mr-2 h-4 w-4" />
              <span>Account</span>
            </DropdownMenuItem>
          )}
          
          {/* Go to Billing Details */}
          {navigateToBilling && (
            <DropdownMenuItem className="cursor-pointer" onClick={navigateToBilling}>
              <CreditCard className="mr-2 h-4 w-4" />
              <span>Billing</span>
            </DropdownMenuItem>
          )}
          
          {/* Go to Upgrade Page */}
          {navigateToUpgrade && (
            <DropdownMenuItem className="cursor-pointer" onClick={navigateToUpgrade}>
              <Rocket className="mr-2 h-4 w-4" />
              <span>Upgrade Plan</span>
            </DropdownMenuItem>
          )}

          {navigateToReferral && (
            <DropdownMenuItem className="cursor-pointer" onClick={navigateToReferral}>
              <Gift className="mr-2 h-4 w-4" />
              <span>Referrals</span>
            </DropdownMenuItem>
          )}
          
          {/* Go to Pharmacy Profile (Pharmacist Only) */}
          {navigateToPharmacyProfile && (
            <DropdownMenuItem className="cursor-pointer" onClick={navigateToPharmacyProfile}>
              <User className="mr-2 h-4 w-4" />
              <span>Pharmacy Profile</span>
            </DropdownMenuItem>
          )}
          
          {/* Go to Doctor Profile (Doctor Only) */}
          {navigateToDoctorProfile && (
            <DropdownMenuItem className="cursor-pointer" onClick={navigateToDoctorProfile}>
              <User className="mr-2 h-4 w-4" />
              <span>Doctor Profile</span>
            </DropdownMenuItem>
          )}
          
          {/* Go to Pharmacy Dashboard (Pharmacist Only) */}
          {navigateToPharmacyDashboard && (
            <DropdownMenuItem className="cursor-pointer" onClick={navigateToPharmacyDashboard}>
              <Home className="mr-2 h-4 w-4" />
              <span>Dashboard</span>
            </DropdownMenuItem>
          )}
          
          <DropdownMenuSeparator />
          
          {/* Logout Button */}
          {handleLogout && (
            <DropdownMenuItem className="cursor-pointer text-destructive" onClick={handleLogout}>
              <LogOut className="mr-2 h-4 w-4" />
              <span>Logout</span>
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      
      {fileInputRef && handleFileChange && (
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          accept="image/*"
          style={{ display: 'none' }}
        />
      )}
    </div>
  );
};

export default SidebarUserMenu;

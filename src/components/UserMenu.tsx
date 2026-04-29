
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import UserAvatar from "./user-menu/UserAvatar";
import { UserMenuItems } from "./user-menu/UserMenuItems";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/auth/useAuth";
import { Skeleton } from "@/components/ui/skeleton";
import { useCallback, memo, useEffect, useRef, useState } from "react";
import { hasV2SessionStorage } from "@/lib/auth/bootstrapV2Profile";
import { uploadUserAvatarApi } from "@/services/avatarApi";
import { toast } from "@/components/ui/use-toast";
import { useRecoilState } from "recoil";
import { userAvatarState } from "@/store/user/atoms";

const UserMenu = memo(() => {
  const { isAuthenticated, isLoading, profile, userRole } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [avatarUrl, setAvatarUrl] = useRecoilState(userAvatarState);
  
  // Format role for display - capitalize first letter
  const formattedRole = userRole ? 
    userRole.charAt(0).toUpperCase() + userRole.slice(1) : 
    'User';
  
  // Set initial avatar URL from profile only once
  useEffect(() => {
    if (profile?.avatar_url && !avatarUrl) {
      setAvatarUrl(profile.avatar_url);
    }
  }, [profile?.avatar_url, setAvatarUrl, avatarUrl]);
  
  const handleNavigateToLogin = useCallback(() => {
    navigate('/login', { replace: true });
  }, [navigate]);

  const handleAvatarClick = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  }, []);

  const handleMenuToggle = useCallback((open: boolean) => {
    setMenuOpen(open);
  }, []);

  const handleFileChange = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && profile?.id) {
      try {
        toast({
          title: "Uploading photo",
          description: "Your profile picture is being updated...",
        });

        const userId = profile.id;
        if (!userId) {
          toast({
            variant: "destructive",
            title: "Error",
            description: "User not found",
          });
          return;
        }

        const { url } = await uploadUserAvatarApi(file);
        const publicUrl = `${url}${url.includes("?") ? "&" : "?"}t=${Date.now()}`;

        // Update Recoil state without timestamp
        setAvatarUrl(publicUrl);

        toast({
          title: "Success",
          description: "Profile picture updated successfully",
        });
      } catch (error: any) {
        console.error("Error uploading avatar:", error);
        toast({
          variant: "destructive",
          title: "Error",
          description: error.message || "Failed to update profile picture",
        });
      } finally {
        e.target.value = "";
      }
    }
  }, [profile?.id, setAvatarUrl]);

  const shouldShowSkeleton =
    isLoading && !isAuthenticated && !hasV2SessionStorage();
  const isEffectivelyAuthenticated = isAuthenticated || hasV2SessionStorage();

  // Memoize the user profile prop to prevent unnecessary re-renders
  const avatarProfile = profile && avatarUrl ? {
    ...profile,
    avatar_url: avatarUrl
  } : profile;

  if (shouldShowSkeleton) {
    return (
      <div className="h-10 w-10 rounded-full">
        <Skeleton className="h-full w-full rounded-full" />
      </div>
    );
  }

  // If not authenticated and not loading, show login button
  if (!isEffectivelyAuthenticated) {
    return (
      <button
        onClick={handleNavigateToLogin}
        className="text-primary hover:text-primary/80 transition-colors"
        data-testid="login-button"
      >
        Connection
      </button>
    );
  }

  // If authenticated, show user menu
  return (
    <DropdownMenu open={menuOpen} onOpenChange={handleMenuToggle}>
      <div className="flex items-center space-x-2">
        <UserAvatar 
          userProfile={avatarProfile} 
          canUpload={true} 
          onAvatarClick={handleAvatarClick}
          isAvailable={isEffectivelyAuthenticated}
          showStatus={true}
        />
        <input
          type="file"
          ref={fileInputRef}
          className="hidden"
          accept="image/*"
          onChange={handleFileChange}
        />
        <DropdownMenuTrigger asChild>
          <button 
            type="button"
            data-testid="user-menu-trigger"
            className="flex flex-col items-start hover:opacity-80 transition-opacity cursor-pointer outline-none text-sm"
            aria-label="User menu"
          >
            <span className="font-medium">{profile?.full_name || 'User'}</span>
            <span className="text-xs text-muted-foreground">{formattedRole}</span>
          </button>
        </DropdownMenuTrigger>
      </div>
      <DropdownMenuContent 
        align="end" 
        sideOffset={5}
        className="z-[9999] w-56 bg-white border rounded-md shadow-lg animate-in fade-in-0 zoom-in-95"
      >
        <UserMenuItems />
      </DropdownMenuContent>
    </DropdownMenu>
  );
});

UserMenu.displayName = 'UserMenu';

export default UserMenu;

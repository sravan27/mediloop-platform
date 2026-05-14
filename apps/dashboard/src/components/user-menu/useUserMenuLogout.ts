import { useRecoilState, useResetRecoilState } from "recoil";
import { authState } from "@/store/auth/atoms";
import {
  userAvatarState,
  userSelfPresenceAvailableAtom,
} from "@/store/user/atoms";
import { useToast } from "@/components/ui/use-toast";
import { useNavigate } from "react-router-dom";
import { clearAllCookies, broadcastAuthEvent } from "@/lib/auth/sessionUtils";
import { authClient } from "@/services/authClient";

// Encapsulate logout logic so the main menu stays clean and testable
export function useUserMenuLogout() {
  const [, setAuth] = useRecoilState(authState);
  const resetAvatar = useResetRecoilState(userAvatarState);
  const resetPresence = useResetRecoilState(userSelfPresenceAvailableAtom);
  const { toast } = useToast();
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      console.log("Logout initiated from UserMenu");

      resetAvatar();
      resetPresence();

      // 1. Immediately clear auth state to update UI
      setAuth({
        user: null,
        profile: null,
        isLoading: false,
        permissions: [],
      });
      
      // 2. Clear in-memory JWT client state (V2 + legacy keys)
      authClient.logout();

      // 3. Clear localStorage and sessionStorage
      try {
        localStorage.clear();
        sessionStorage.clear();
        localStorage.removeItem("selectedCountry");
      } catch (e) {
        console.error("Error clearing storage:", e);
      }

      // 4. Clear cookies
      clearAllCookies();

      // 5. Broadcast logout event to other tabs
      broadcastAuthEvent("LOGOUT");

      // 6. Show success toast
      toast({ 
        title: "Logged out", 
        description: "You have been successfully logged out" 
      });
      
      // 7. Redirect without a full page reload; full reload caused the login page to flash twice.
      navigate("/login", { replace: true });
    } catch (error) {
      console.error("Logout error:", error);
      toast({
        variant: "destructive",
        title: "Logout failed",
        description: "There was an error logging out. Please try again.",
      });
    }
  };

  return { handleLogout };
}

import { useNavigate } from "react-router-dom";
import { useResetRecoilState } from "recoil";

import { toast } from "@/components/ui/use-toast";
import { broadcastAuthEvent, clearAllCookies } from "@/lib/auth/sessionUtils";
import { authClient } from "@/services/authClient";
import {
  userAvatarState,
  userSelfPresenceAvailableAtom,
} from "@/store/user/atoms";

/**
 * Sidebar logout flow.
 *
 * Symmetric with `useUserMenuLogout` so both entry points clear the same V2
 * (Neon-backed) state. Slice 2 of the migration removed the
 * `supabase.auth.signOut()` call that used to live here — V2 sessions live
 * entirely in `authClient` + localStorage, and `authClient.logout()` already
 * wipes both legacy and V2 keys.
 */
export const useSidebarLogout = () => {
  const navigate = useNavigate();
  const resetAvatar = useResetRecoilState(userAvatarState);
  const resetPresence = useResetRecoilState(userSelfPresenceAvailableAtom);

  const handleLogout = async () => {
    try {
      console.log("Logout initiated from Sidebar");

      try {
        localStorage.clear();
        sessionStorage.clear();
      } catch (e) {
        console.error("Error clearing storage:", e);
      }

      authClient.logout();
      clearAllCookies();

      try {
        localStorage.removeItem("selectedCountry");
      } catch (err) {
        console.error("Error removing selectedCountry:", err);
      }

      resetAvatar();
      resetPresence();

      broadcastAuthEvent("LOGOUT");

      toast({
        title: "Logged out",
        description: "You have been successfully logged out",
      });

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
};

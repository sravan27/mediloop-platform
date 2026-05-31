import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ProfileForm } from "./profile/ProfileForm";
import { ProfileDisplay } from "./profile/ProfileDisplay";
import { DefaultAddress } from "./profile/DefaultAddress";
import { toast } from "@/components/ui/use-toast";
import CNSCardScanner from "./CNSCardScanner";
import { patchAppProfile } from "@/services/profileApi";
import { fetchProfileForV2Jwt } from "@/hooks/auth/useProfileFetch";
import { V2_SESSION_STORAGE_KEYS } from "@/lib/auth/v2SessionStorage";
import { useAuth } from "@/hooks/auth/useAuth";
import type { UserProfile } from "@/types/user";

/**
 * Profile tab: reads via `fetchProfileForV2Jwt`; edits + CNS metadata via
 * Slice 7b `PATCH /api/auth/profile` (`profileApi.patchAppProfile`).
 */

const PersonalDetails = () => {
  const [isEditing, setIsEditing] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const queryClient = useQueryClient();
  const { profile: authProfile } = useAuth();

  const { data: profile, isLoading, error } = useQuery({
    queryKey: ["profile"],
    queryFn: async (): Promise<UserProfile> => {
      const v2UserId = localStorage.getItem(V2_SESSION_STORAGE_KEYS.USER_ID);
      const v2Token =
        localStorage.getItem(V2_SESSION_STORAGE_KEYS.ACCESS_TOKEN) ||
        localStorage.getItem("auth_token");
      if (!v2UserId || !v2Token) {
        throw new Error("Session expired — please sign in again.");
      }
      const r = await fetchProfileForV2Jwt(v2UserId, v2Token);
      if (r.status === "ok") {
        return r.profile;
      }
      if (r.status === "unauthorized") {
        throw new Error("Session expired — please sign in again.");
      }
      throw new Error("Failed to load profile from the server.");
    },
  });

  useEffect(() => {
    if (!error) return;
    console.error("Profile error:", error);
    toast({
      variant: "destructive",
      title: "Error",
      description:
        error instanceof Error ? error.message : "Failed to load profile data",
    });
  }, [error]);

  const handleScanComplete = async (
    frontImage: string,
    backImage: string,
    cardNumber: string,
  ) => {
    try {
      await patchAppProfile({
        cns_number: cardNumber,
        cns_card_front_url: frontImage,
        cns_card_back_url: backImage,
      });
      await queryClient.invalidateQueries({ queryKey: ["profile"] });
      toast({
        title: "CNS card saved",
        description: "Your CNS card information has been updated.",
      });
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Could not save CNS card",
        description:
          e instanceof Error ? e.message : "Please try again in a moment.",
      });
    } finally {
      setIsScanning(false);
    }
  };

  if (error) {
    return (
      <div className="rounded-md border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive">
        {error instanceof Error ? error.message : "Failed to load profile data"}
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  const initialFormData = {
    full_name: profile?.full_name || "",
    email: profile?.email || "",
    date_of_birth: profile?.date_of_birth ? new Date(profile.date_of_birth) : null,
    professional_title: profile?.professional_title || "",
  };

  const userRole = authProfile?.role ?? profile?.role ?? null;

  // When image is updated, we need to invalidate the profile query
  const handleAvatarUpdate = async (url: string) => {
    queryClient.setQueryData(["profile"], (oldData: UserProfile | undefined) => {
      if (!oldData) return oldData;
      return { ...oldData, avatar_url: url };
    });

    await queryClient.invalidateQueries({ queryKey: ["profile"] });
  };

  return (
    <div className="space-y-8">
      {isEditing ? (
        <ProfileForm
          initialData={initialFormData}
          userRole={userRole}
          onCancel={() => setIsEditing(false)}
          onSaved={() => setIsEditing(false)}
        />
      ) : (
        <>
          <ProfileDisplay
            profile={profile}
            userRole={userRole}
            onEdit={() => setIsEditing(true)}
            onScanCNS={() => setIsScanning(true)}
            onAvatarUpdate={handleAvatarUpdate}
          />
          <DefaultAddress />
          {/* Removed DoctorStampSignature from here as it will only be shown in the dedicated tab */}
        </>
      )}

      {isScanning && (
        <CNSCardScanner
          onClose={() => setIsScanning(false)}
          onScanComplete={handleScanComplete}
        />
      )}
    </div>
  );
};

export default PersonalDetails;

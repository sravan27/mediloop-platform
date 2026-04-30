import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { ProfileForm } from "./profile/ProfileForm";
import { ProfileDisplay } from "./profile/ProfileDisplay";
import { DefaultAddress } from "./profile/DefaultAddress";
import { toast } from "@/components/ui/use-toast";
import CNSCardScanner from "./CNSCardScanner";
import { fetchProfileForV2Jwt } from "@/hooks/auth/useProfileFetch";
import { V2_SESSION_STORAGE_KEYS } from "@/lib/auth/v2SessionStorage";
import type { UserProfile } from "@/types/user";
// We're keeping the import but will conditionally render it only in specific views

const PersonalDetails = () => {
  const [isEditing, setIsEditing] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const queryClient = useQueryClient();

  const { data: profile, isLoading, error } = useQuery({
    queryKey: ["profile"],
    queryFn: async (): Promise<UserProfile> => {
      const v2UserId = localStorage.getItem(V2_SESSION_STORAGE_KEYS.USER_ID);
      const v2Token =
        localStorage.getItem(V2_SESSION_STORAGE_KEYS.ACCESS_TOKEN) ||
        localStorage.getItem("auth_token");
      if (v2UserId && v2Token) {
        const r = await fetchProfileForV2Jwt(v2UserId, v2Token);
        if (r.status === "ok") {
          console.log("Profile data (V2 API):", r.profile);
          return r.profile;
        }
        if (r.status === "unauthorized") {
          throw new Error("Session expired — please sign in again.");
        }
        throw new Error("Failed to load profile from the server.");
      }

      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("No user found");

      const { data: profileData, error: profileError } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .single();

      if (profileError) throw profileError;
      console.log("Profile data:", profileData);
      return profileData as UserProfile;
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

  const handleScanComplete = async (frontImage: string, backImage: string, cardNumber: string) => {
    const v2UserId = localStorage.getItem(V2_SESSION_STORAGE_KEYS.USER_ID);
    const { data: { user } } = await supabase.auth.getUser();
    const userId = v2UserId || user?.id;
    if (!userId) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "No user found",
      });
      return;
    }

    console.log('Updating CNS card info with URLs:', { frontImage, backImage, cardNumber });

    const { error: updateError } = await supabase
      .from('profiles')
      .update({
        cns_card_front: frontImage,
        cns_card_back: backImage,
        cns_number: cardNumber,
      })
      .eq('id', userId);

    if (updateError) {
      console.error('Update error:', updateError);
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to update CNS card information",
      });
      return;
    }

    await queryClient.invalidateQueries({ queryKey: ['profile'] });

    toast({
      title: "Success",
      description: "CNS card information updated successfully",
    });
    setIsScanning(false);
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
  };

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
          onCancel={() => setIsEditing(false)}
          profile={profile}
        />
      ) : (
        <>
          <ProfileDisplay
            profile={profile}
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

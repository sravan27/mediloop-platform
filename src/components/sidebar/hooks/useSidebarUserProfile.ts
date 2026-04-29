import { useRef } from "react";
import { useSetRecoilState } from "recoil";
import { UserProfile } from "@/types/user";
import { toast } from "@/components/ui/use-toast";
import { supabase } from "@/lib/supabase";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/auth/useAuth";
import {
  DOCTOR_LOGO_OPTIMIZE_OPTIONS,
  optimizeImageForWeb,
} from "@/lib/image/optimizeImageForWeb";
import { uploadProfessionalAssetApi } from "@/services/professionalAssetsApi";
import { authState } from "@/store/auth/atoms";
import { refreshV2SessionAfterProfessionalAsset } from "@/hooks/auth/refreshV2SessionAfterProfessionalAsset";

export const useSidebarUserProfile = (profile: UserProfile | null) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const setAuth = useSetRecoilState(authState);
  const { userRole } = useAuth();

  const getUserInitials = () => {
    if (userRole === "pharmacist" && profile?.pharmacy_name) {
      const pharmacyNames = profile.pharmacy_name.split(" ");
      if (pharmacyNames.length === 1) {
        return pharmacyNames[0].charAt(0).toUpperCase();
      }
      return (
        pharmacyNames[0].charAt(0) +
        pharmacyNames[pharmacyNames.length - 1].charAt(0)
      ).toUpperCase();
    }

    if (!profile?.full_name) return "";
    const names = profile.full_name.split(" ");
    if (names.length === 1) return names[0].charAt(0).toUpperCase();
    return (names[0].charAt(0) + names[names.length - 1].charAt(0)).toUpperCase();
  };

  const handleAvatarClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;

    const resetInput = () => {
      e.target.value = "";
    };

    try {
      toast({
        title: "Uploading image",
        description: "Your profile image is being updated...",
      });

      const compressible = /^image\/(jpeg|png|webp|gif)$/i.test(rawFile.type);

      // Doctor practice logo: R2/MinIO via API (Neon auth.users), not Supabase Storage.
      if (userRole === "doctor") {
        const file = compressible
          ? await optimizeImageForWeb(rawFile, DOCTOR_LOGO_OPTIMIZE_OPTIONS)
          : rawFile;
        await uploadProfessionalAssetApi("stamp", file);
        refreshV2SessionAfterProfessionalAsset(setAuth);
        await queryClient.invalidateQueries({ queryKey: ["profile"] });
        toast({
          title: "Success",
          description: "Doctor cabinet logo updated successfully",
        });
        resetInput();
        return;
      }

      const file = compressible
        ? await optimizeImageForWeb(rawFile)
        : rawFile;

      const userId =
        (await supabase.auth.getUser()).data.user?.id ?? profile?.id;
      if (!userId) throw new Error("User not authenticated");

      const bucketName = "pharmacy-images";
      let filePath;

      if (userRole === "pharmacist") {
        const { data: pharmacyData } = await supabase
          .from("user_pharmacies")
          .select("pharmacy_id")
          .eq("user_id", userId)
          .single();

        const pharmacyId = pharmacyData?.pharmacy_id;

        filePath = pharmacyId
          ? `pharmacies/${pharmacyId}/${Date.now()}-${file.name.replace(/\s+/g, "_")}`
          : `users/${userId}/${Date.now()}-${file.name.replace(/\s+/g, "_")}`;
      } else {
        filePath = `users/${userId}/${Date.now()}-${file.name.replace(/\s+/g, "_")}`;
      }

      const { error: uploadError } = await supabase.storage
        .from(bucketName)
        .upload(filePath, file, {
          upsert: true,
          cacheControl: "3600",
        });

      if (uploadError) {
        console.error("Upload error details:", uploadError);
        throw uploadError;
      }

      const {
        data: { publicUrl },
      } = supabase.storage.from(bucketName).getPublicUrl(filePath);

      const urlWithCache = `${publicUrl}?t=${Date.now()}`;

      const fieldToUpdate =
        userRole === "pharmacist"
          ? "pharmacy_logo_url"
          : "avatar_url";

      const { error: updateError } = await supabase
        .from("profiles")
        .update({ [fieldToUpdate]: urlWithCache })
        .eq("id", userId);

      if (updateError) {
        console.error("Update error details:", updateError);
        throw updateError;
      }

      if (userRole === "pharmacist") {
        const { data: pharmacyData } = await supabase
          .from("user_pharmacies")
          .select("pharmacy_id")
          .eq("user_id", userId)
          .single();

        if (pharmacyData?.pharmacy_id) {
          const { error: metadataError } = await supabase
            .from("pharmacy_metadata")
            .upsert({
              pharmacy_id: pharmacyData.pharmacy_id,
              logo_url: urlWithCache,
            });

          if (metadataError) {
            console.error("Error updating pharmacy metadata:", metadataError);
          }
        }
      }

      await queryClient.invalidateQueries({ queryKey: ["profile"] });

      toast({
        title: "Success",
        description: `${
          userRole === "pharmacist" ? "Pharmacy logo" : "Profile image"
        } updated successfully`,
      });
      resetInput();
    } catch (error) {
      console.error("Error uploading image:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: `Failed to update ${
          userRole === "pharmacist"
            ? "pharmacy logo"
            : userRole === "doctor"
              ? "doctor cabinet logo"
              : "profile image"
        }`,
      });
      resetInput();
    }
  };

  return {
    fileInputRef,
    getUserInitials,
    handleAvatarClick,
    handleFileChange,
  };
};

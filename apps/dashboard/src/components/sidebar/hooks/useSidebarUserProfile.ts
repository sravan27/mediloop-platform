import { useRef } from "react";
import { useSetRecoilState } from "recoil";
import { UserProfile } from "@/types/user";
import { toast } from "@/components/ui/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/auth/useAuth";
import {
  DOCTOR_LOGO_OPTIMIZE_OPTIONS,
  optimizeImageForWeb,
} from "@/lib/image/optimizeImageForWeb";
import { uploadProfessionalAssetApi } from "@/services/professionalAssetsApi";
import { uploadUserAvatarApi } from "@/services/avatarApi";
import { authState } from "@/store/auth/atoms";
import { refreshV2SessionAfterProfessionalAsset } from "@/hooks/auth/refreshV2SessionAfterProfessionalAsset";

/**
 * Slice 7b — Pharmacist sidebar avatar opens the pharmacy logo upload, which
 * shares the Neon professional-assets `stamp` slot (`pharmacist_stamp_r2_key`).
 */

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

      if (userRole === "pharmacist") {
        const file = compressible
          ? await optimizeImageForWeb(rawFile, DOCTOR_LOGO_OPTIMIZE_OPTIONS)
          : rawFile;
        const uploadFile =
          file instanceof File
            ? file
            : new File([file], rawFile.name || "logo.png", {
                type: rawFile.type || "image/png",
              });
        await uploadProfessionalAssetApi("stamp", uploadFile);
        refreshV2SessionAfterProfessionalAsset(setAuth);
        await queryClient.invalidateQueries({ queryKey: ["profile"] });
        if (profile?.id) {
          await queryClient.invalidateQueries({
            queryKey: ["userProfile", profile.id],
          });
        }
        toast({
          title: "Success",
          description: "Pharmacy logo updated successfully",
        });
        resetInput();
        return;
      }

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

      // Patient (and any other non-doctor / non-pharmacist) headshot.
      const file = compressible ? await optimizeImageForWeb(rawFile) : rawFile;
      await uploadUserAvatarApi(
        file instanceof File
          ? file
          : new File([file], rawFile.name || "avatar.jpg", {
              type: rawFile.type || "image/jpeg",
            }),
      );
      await queryClient.invalidateQueries({ queryKey: ["profile"] });
      if (profile?.id) {
        await queryClient.invalidateQueries({
          queryKey: ["userProfile", profile.id],
        });
      }
      toast({
        title: "Success",
        description: "Profile image updated successfully",
      });
      resetInput();
    } catch (error) {
      console.error("Error uploading image:", error);
      toast({
        variant: "destructive",
        title: "Error",
        description: `Failed to update ${
          userRole === "doctor"
            ? "doctor cabinet logo"
            : userRole === "pharmacist"
              ? "pharmacy logo"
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

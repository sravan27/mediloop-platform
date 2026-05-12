import { useState, useCallback } from "react";
import type { Canvas } from "fabric";
import { useSetRecoilState } from "recoil";
import { authState } from "@/store/auth/atoms";
import { toast } from "sonner";
import {
  doctorLogoUrlState,
  doctorSignatureUrlState,
  pharmacistStampUrlState,
  pharmacistSignatureUrlState,
} from "@/store/images/atoms";
import {
  deleteProfessionalAssetApi,
  uploadProfessionalAssetApi,
} from "@/services/professionalAssetsApi";
import { refreshV2SessionAfterProfessionalAsset } from "@/hooks/auth/refreshV2SessionAfterProfessionalAsset";

export const useR2SaveCanvas = (
  type: "stamp" | "signature",
  userRole: "doctor" | "pharmacist",
) => {
  const [isLoading, setIsLoading] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const setAuth = useSetRecoilState(authState);
  const setDoctorLogoUrl = useSetRecoilState(doctorLogoUrlState);
  const setDoctorSignatureUrl = useSetRecoilState(doctorSignatureUrlState);
  const setPharmacistStampUrl = useSetRecoilState(pharmacistStampUrlState);
  const setPharmacistSignatureUrl = useSetRecoilState(
    pharmacistSignatureUrlState,
  );

  const setRecoilUrl = useCallback(
    (url: string | null) => {
      if (userRole === "doctor" && type === "stamp") setDoctorLogoUrl(url);
      else if (userRole === "doctor" && type === "signature")
        setDoctorSignatureUrl(url);
      else if (userRole === "pharmacist" && type === "stamp")
        setPharmacistStampUrl(url);
      else setPharmacistSignatureUrl(url);
    },
    [
      userRole,
      type,
      setDoctorLogoUrl,
      setDoctorSignatureUrl,
      setPharmacistStampUrl,
      setPharmacistSignatureUrl,
    ],
  );

  const saveCanvas = useCallback(
    async (canvas: Canvas) => {
      setIsLoading(true);
      try {
        const dataUrl = canvas.toDataURL({
          format: "png",
          quality: 1,
          multiplier: 1.5,
        });
        const blob = await fetch(dataUrl).then((r) => r.blob());
        if (blob.size > 2 * 1024 * 1024) {
          throw new Error(
            "Image is too large (max 2 MB). Try a smaller canvas or less detail.",
          );
        }
        const file = new File([blob], `${type}.png`, { type: "image/png" });
        const { url } = await uploadProfessionalAssetApi(type, file);
        setRecoilUrl(url);
        refreshV2SessionAfterProfessionalAsset(setAuth);
        toast.success(
          `Your ${type === "stamp" ? "stamp" : "signature"} has been saved.`,
        );
        return url;
      } catch (error) {
        console.error("Error saving canvas to R2:", error);
        toast.error(
          `Failed to save: ${error instanceof Error ? error.message : "Unknown error"}`,
        );
        return null;
      } finally {
        setIsLoading(false);
      }
    },
    [type, setRecoilUrl, setAuth],
  );

  const deleteCanvasImage = useCallback(async () => {
    setIsDeleting(true);
    try {
      await deleteProfessionalAssetApi(type);
      setRecoilUrl(null);
      refreshV2SessionAfterProfessionalAsset(setAuth);
    } catch (error) {
      console.error("Error deleting professional asset:", error);
      throw error;
    } finally {
      setIsDeleting(false);
    }
  }, [type, setRecoilUrl, setAuth]);

  return {
    saveCanvas,
    deleteCanvasImage,
    isLoading,
    isDeleting,
  };
};

import React, { useRef, useState } from "react";
import { toast } from "@/components/ui/use-toast";
import { Button } from "@/components/ui/button";
import { Image, Upload } from "lucide-react";
import { useSetRecoilState } from "recoil";
import { pharmacyLogoUrlState, doctorLogoUrlState } from "@/store/images/atoms";
import {
  updatePharmacyWorkspaceApi,
  updateDoctorWorkspaceApi,
} from "@/services/professionalWorkspaceApi";
import { optimizeImageForWeb } from "@/lib/image/optimizeImageForWeb";

/** Stored as base64 data URL in DB — keep binary small so JSON body stays reasonable */
const MAX_BINARY_BYTES = 720 * 1024;

interface ProfessionalImageUploadProps {
  entityId: string;
  entityType: "doctor" | "pharmacy";
  logoUrl: string | null | undefined;
  onImageUpdate: (newLogoUrl: string) => void;
  /** Refetch workspace after a successful save (keeps profile + sidebar in sync). */
  onUploadSuccess?: () => void | Promise<void>;
  userId?: string;
}

/** Do not append query params to the src — that corrupts `data:image/...;base64,...` URLs. */
function logoImgSrc(url: string): string {
  return url.trim();
}

const ProfessionalImageUpload: React.FC<ProfessionalImageUploadProps> = ({
  entityType,
  logoUrl,
  onImageUpdate,
  onUploadSuccess,
}) => {
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadInFlight = useRef(false);
  const setPharmacyLogoUrl = useSetRecoilState(pharmacyLogoUrlState);
  const setDoctorLogoUrl = useSetRecoilState(doctorLogoUrlState);

  const handleImageClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.files?.[0];
    const input = e.target;
    if (!raw) return;
    if (uploadInFlight.current) return;

    const compressible = /^image\/(jpeg|png|webp|gif)$/i.test(raw.type);
    if (!compressible && raw.size > MAX_BINARY_BYTES) {
      toast({
        variant: "destructive",
        title: "File too large",
        description: "Please choose an image under about 700 KB.",
      });
      input.value = "";
      return;
    }

    uploadInFlight.current = true;
    try {
      setIsUploading(true);
      toast({
        title: "Uploading image",
        description: `Saving your ${entityType} logo…`,
      });

      const file = compressible
        ? await optimizeImageForWeb(raw, {
            maxBytes: MAX_BINARY_BYTES,
            maxSide: 1600,
            minMaxSide: 320,
            minQuality: 0.32,
          })
        : raw;

      if (file.size > MAX_BINARY_BYTES) {
        toast({
          variant: "destructive",
          title: "File still too large",
          description:
            "After compression the image is still too large. Try a smaller or simpler image.",
        });
        return;
      }

      const dataUrl = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = () => reject(new Error("read failed"));
        r.readAsDataURL(file);
      });

      if (entityType === "pharmacy") {
        await updatePharmacyWorkspaceApi({ logo_url: dataUrl });
        setPharmacyLogoUrl(dataUrl);
      } else {
        await updateDoctorWorkspaceApi({ logo_url: dataUrl });
        setDoctorLogoUrl(dataUrl);
      }

      onImageUpdate(dataUrl);
      await onUploadSuccess?.();

      toast({
        title: "Success",
        description: `${entityType.charAt(0).toUpperCase() + entityType.slice(1)} image updated`,
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : "Unknown error";
      console.error(`Error uploading ${entityType} image:`, error);
      toast({
        variant: "destructive",
        title: "Error",
        description: msg,
      });
    } finally {
      uploadInFlight.current = false;
      setIsUploading(false);
      input.value = "";
    }
  };

  const entityLabel = entityType.charAt(0).toUpperCase() + entityType.slice(1);

  return (
    <div
      onClick={handleImageClick}
      className="w-full h-48 bg-gray-100 rounded-lg flex items-center justify-center cursor-pointer relative overflow-hidden border border-dashed border-gray-300 hover:bg-gray-50 transition-colors"
    >
      {logoUrl ? (
        <div className="flex h-full w-full items-center justify-center relative">
          <img
            key={logoUrl}
            src={logoImgSrc(logoUrl)}
            alt={`${entityLabel} Logo`}
            className="max-h-full max-w-full object-contain"
          />
          <div className="absolute inset-0 bg-black bg-opacity-30 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
            <Button variant="outline" className="bg-white/80">
              <Upload className="mr-2 h-4 w-4" />
              Change Image
            </Button>
          </div>
        </div>
      ) : (
        <div className="text-center">
          <Image className="mx-auto h-12 w-12 text-gray-400" />
          <h3 className="mt-2 text-sm font-semibold text-gray-900">
            Upload {entityLabel.toLowerCase()} image
          </h3>
          <p className="mt-1 text-sm text-gray-500">
            Click to upload a logo — large images are compressed automatically before saving.
          </p>
        </div>
      )}
      <input
        type="file"
        ref={fileInputRef}
        className="hidden"
        accept="image/*"
        onChange={handleFileChange}
        disabled={isUploading}
      />
    </div>
  );
};

export default ProfessionalImageUpload;

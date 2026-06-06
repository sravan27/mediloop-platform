
import React, { useState, useRef, useEffect } from 'react';
import { Camera, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { User } from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import Webcam from 'react-webcam';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/auth/useAuth';
import { uploadUserAvatarApi } from "@/services/avatarApi";
import { uploadProfessionalAssetApi } from "@/services/professionalAssetsApi";
import { faceAwareHeadshotCrop } from "@/lib/image/faceAwareHeadshotCrop";
import { optimizeImageForWeb } from "@/lib/image/optimizeImageForWeb";
import { useRecoilState, useSetRecoilState } from 'recoil';
import { userAvatarState } from '@/store/user/atoms';
import { doctorLogoUrlState, doctorSignatureUrlState, pharmacyLogoUrlState } from '@/store/images/atoms';
import { ProfileCompletionRing } from './ProfileCompletionRing';

/**
 * Slice 7b — Pharmacy storefront logo uses the same Neon professional-asset
 * slot as the pharmacist stamp (`pharmacist_stamp_r2_key`), consistent with how
 * the doctor cabinet image maps to `doctor_logo_r2_key`.
 */

interface AvatarUploadProps {
  currentAvatarUrl: string | null;
  onAvatarUpdate: (url: string) => void;
  label?: string;
  /** When set, shows a circular profile-completion ring around the avatar. */
  completionPercent?: number;
}

const AvatarUpload = ({ currentAvatarUrl, onAvatarUpdate, label = "Profile Photo", completionPercent }: AvatarUploadProps) => {
  const [isUploading, setIsUploading] = useState(false);
  const [showCamera, setShowCamera] = useState(false);
  const webcamRef = useRef<Webcam>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const { userRole, user, profile: authProfile } = useAuth();
  
  // Use Recoil state for image URLs
  const [avatarUrl, setAvatarUrl] = useRecoilState(userAvatarState);
  const setDoctorLogoUrl = useSetRecoilState(doctorLogoUrlState);
  const setDoctorSignatureUrl = useSetRecoilState(doctorSignatureUrlState);
  const setPharmacyLogoUrl = useSetRecoilState(pharmacyLogoUrlState);
  
  // Add a state to track the local avatar URL for immediate display
  const [localAvatarUrl, setLocalAvatarUrl] = useState<string | null>(currentAvatarUrl);

  // Set initial Recoil state from props
  useEffect(() => {
    if (currentAvatarUrl) {
      if (label.toLowerCase().includes('stamp')) {
        setDoctorLogoUrl(currentAvatarUrl);
      } else if (label.toLowerCase().includes('signature')) {
        setDoctorSignatureUrl(currentAvatarUrl);
      } else if (userRole === 'pharmacist' && label.toLowerCase().includes('logo')) {
        setPharmacyLogoUrl(currentAvatarUrl);
      } else if (!avatarUrl) {
        setAvatarUrl(currentAvatarUrl);
      }
    }
  }, [currentAvatarUrl, label, userRole]);

  const uploadAvatar = async (file: File) => {
    try {
      setIsUploading(true);

      const isPharmacyLogo =
        userRole === "pharmacist" && label.toLowerCase().includes("logo");
      const isStamp = label.toLowerCase().includes("stamp");
      const isSignature = label.toLowerCase().includes("signature");
      const isHeadshot = !isStamp && !isSignature && !isPharmacyLogo;

      const optimizedBlob = isHeadshot
        ? await optimizeHeadshot(file)
        : await optimizeImageForWeb(file, {
            maxBytes: 2 * 1024 * 1024,
            maxSide: 1600,
          });

      const userId = authProfile?.id ?? user?.id ?? null;

      const finalizeAfterUpload = async (publicUrlWithCacheBust: string) => {
        onAvatarUpdate(publicUrlWithCacheBust);
        setLocalAvatarUrl(null);
        await queryClient.invalidateQueries({ queryKey: ["profile"] });
        if (userId) {
          await queryClient.invalidateQueries({
            queryKey: ["userProfile", userId],
          });
        }
        toast({ title: "Success", description: `${label} updated successfully` });
      };

      if (isHeadshot) {
        const headshotFile = new File([optimizedBlob], "avatar.jpg", {
          type: "image/jpeg",
        });
        const { url } = await uploadUserAvatarApi(headshotFile);
        const publicUrlWithCacheBust = `${url}${url.includes("?") ? "&" : "?"}t=${Date.now()}`;
        setAvatarUrl(publicUrlWithCacheBust);
        await finalizeAfterUpload(publicUrlWithCacheBust);
        return;
      }

      if (isStamp || isSignature) {
        const assetFile =
          optimizedBlob instanceof File
            ? optimizedBlob
            : new File([optimizedBlob], file.name || "asset.png", {
                type: file.type || "image/png",
              });
        const assetType: "stamp" | "signature" = isStamp ? "stamp" : "signature";
        const { url } = await uploadProfessionalAssetApi(assetType, assetFile);
        const publicUrlWithCacheBust = `${url}${url.includes("?") ? "&" : "?"}t=${Date.now()}`;
        if (isStamp) {
          setDoctorLogoUrl(publicUrlWithCacheBust);
        } else {
          setDoctorSignatureUrl(publicUrlWithCacheBust);
        }
        await finalizeAfterUpload(publicUrlWithCacheBust);
        return;
      }

      if (isPharmacyLogo) {
        const assetFile =
          optimizedBlob instanceof File
            ? optimizedBlob
            : new File([optimizedBlob], file.name || "logo.png", {
                type: file.type || "image/png",
              });
        const { url } = await uploadProfessionalAssetApi("stamp", assetFile);
        const publicUrlWithCacheBust = `${url}${url.includes("?") ? "&" : "?"}t=${Date.now()}`;
        setPharmacyLogoUrl(publicUrlWithCacheBust);
        await finalizeAfterUpload(publicUrlWithCacheBust);
        return;
      }
    } catch (error: unknown) {
      console.error("Error uploading image:", error);
      const message = error instanceof Error ? error.message : "unknown error";
      toast({
        variant: "destructive",
        title: "Error",
        description: `Failed to upload ${label}: ${message}`,
      });
    } finally {
      setIsUploading(false);
    }
  };

  const optimizeHeadshot = async (file: File): Promise<Blob> => {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      const url = URL.createObjectURL(file);
      el.onload = () => {
        URL.revokeObjectURL(url);
        resolve(el);
      };
      el.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Failed to load image"));
      };
      el.src = url;
    });
    return faceAwareHeadshotCrop(img, { outputSize: 640, jpegQuality: 0.86 });
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      console.log('File selected:', file.name, file.type, file.size);
      // Show a temporary preview before uploading
      const localObjectUrl = URL.createObjectURL(file);
      setLocalAvatarUrl(localObjectUrl);
      await uploadAvatar(file);
    }
  };

  const handleCameraCapture = async () => {
    if (webcamRef.current) {
      const imageSrc = webcamRef.current.getScreenshot();
      if (imageSrc) {
        console.log('Captured webcam image');
        // Show a temporary preview before uploading
        setLocalAvatarUrl(imageSrc);
        
        const response = await fetch(imageSrc);
        const blob = await response.blob();
        console.log('Webcam image blob size:', blob.size);
        const file = new File([blob], 'webcam-photo.jpg', { type: 'image/jpeg' });
        await uploadAvatar(file);
        setShowCamera(false);
      }
    }
  };

  // Use the local avatar URL for display, falling back to the prop
  const displayAvatarUrl = localAvatarUrl || currentAvatarUrl;

  const avatarNode = (
    <Avatar className="h-24 w-24">
      <AvatarImage
        key={displayAvatarUrl ?? "avatar-empty"}
        src={displayAvatarUrl || undefined}
        alt="Profile"
        crossOrigin="anonymous"
      />
      <AvatarFallback className="bg-primary/10">
        <User className="h-12 w-12 text-primary" />
      </AvatarFallback>
    </Avatar>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-4">
        {completionPercent != null ? (
          <ProfileCompletionRing percent={completionPercent}>
            {avatarNode}
          </ProfileCompletionRing>
        ) : (
          avatarNode
        )}
        
        <div className="space-y-2">
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
            >
              <Upload className="mr-2 h-4 w-4" />
              Upload {userRole === 'pharmacist' ? 'Logo' : 'Photo'}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowCamera(!showCamera)}
              disabled={isUploading}
            >
              <Camera className="mr-2 h-4 w-4" />
              {showCamera ? 'Hide Camera' : 'Take Photo'}
            </Button>
          </div>
          <input
            type="file"
            ref={fileInputRef}
            className="hidden"
            accept="image/*"
            onChange={handleFileUpload}
          />
          <p className="text-sm text-muted-foreground">
            Recommended: Square JPG, PNG. Max 5MB
          </p>
        </div>
      </div>

      {showCamera && (
        <div className="relative">
          <Webcam
            ref={webcamRef}
            audio={false}
            screenshotFormat="image/jpeg"
            className="rounded-lg"
          />
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2">
            <Button onClick={handleCameraCapture} disabled={isUploading}>
              Capture Photo
            </Button>
            <Button 
              variant="outline" 
              onClick={() => setShowCamera(false)}
              disabled={isUploading}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

export default AvatarUpload;

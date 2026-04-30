
import React, { useState, useRef, useEffect } from 'react';
import { Camera, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { User } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { toast } from '@/components/ui/use-toast';
import Webcam from 'react-webcam';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/auth/useAuth';
import { hasV2SessionStorage } from "@/lib/auth/bootstrapV2Profile";
import { uploadUserAvatarApi } from "@/services/avatarApi";
import { faceAwareHeadshotCrop } from "@/lib/image/faceAwareHeadshotCrop";
import { optimizeImageForWeb } from "@/lib/image/optimizeImageForWeb";
import { useRecoilState, useRecoilValue, useSetRecoilState } from 'recoil';
import { userAvatarState } from '@/store/user/atoms';
import { doctorLogoUrlState, doctorSignatureUrlState, pharmacyLogoUrlState } from '@/store/images/atoms';

interface AvatarUploadProps {
  currentAvatarUrl: string | null;
  onAvatarUpdate: (url: string) => void;
  label?: string;
}

const AvatarUpload = ({ currentAvatarUrl, onAvatarUpdate, label = "Profile Photo" }: AvatarUploadProps) => {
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
      console.log('Starting avatar upload process...');
      
      const isPharmacyLogo =
        userRole === "pharmacist" && label.toLowerCase().includes("logo");
      const isStamp = label.toLowerCase().includes("stamp");
      const isSignature = label.toLowerCase().includes("signature");
      const isHeadshot = !isStamp && !isSignature && !isPharmacyLogo;

      const optimizedFile = isHeadshot
        ? await optimizeHeadshot(file)
        : await optimizeImageForWeb(file, {
            maxBytes: 2 * 1024 * 1024,
            maxSide: 1600,
          });
      console.log("Image optimized, file size:", optimizedFile.size);

      const userId =
        authProfile?.id ??
        user?.id ??
        (await supabase.auth.getUser()).data.user?.id;
      if (!userId) {
        console.error('No user ID found');
        throw new Error('User not authenticated');
      }
      
      console.log('Uploading avatar for user:', userId);

      if (hasV2SessionStorage() && isHeadshot) {
        const headshotFile = new File([optimizedFile], "avatar.jpg", {
          type: "image/jpeg",
        });
        const { url } = await uploadUserAvatarApi(headshotFile);
        const publicUrlWithCacheBust = `${url}${url.includes("?") ? "&" : "?"}t=${Date.now()}`;
        // Parent React Query cache updates first so ProfileDisplay gets new avatar_url immediately.
        onAvatarUpdate(publicUrlWithCacheBust);
        setAvatarUrl(publicUrlWithCacheBust);
        setLocalAvatarUrl(null);
        await queryClient.invalidateQueries({ queryKey: ["profile"] });
        await queryClient.invalidateQueries({ queryKey: ["userProfile", userId] });
        toast({ title: "Success", description: `${label} updated successfully` });
        return;
      }

      // Determine correct bucket and path based on role and asset type
      let bucketName = 'avatars';
      let filePath = `${userId}/${Date.now()}`;
      
      if (userRole === 'pharmacist') {
        bucketName = label.toLowerCase().includes('logo') ? 'pharmacy-logos' : 'avatars';
      } else if (userRole === 'doctor') {
        if (label.toLowerCase().includes('stamp')) {
          bucketName = 'doctor-images';
          filePath = `stamps/${userId}/${Date.now()}`;
        } else if (label.toLowerCase().includes('signature')) {
          bucketName = 'doctor-images';
          filePath = `signatures/${userId}/${Date.now()}`;
        } else {
          bucketName = 'doctor-images';
          filePath = `avatars/${userId}/${Date.now()}`;
        }
      }
      
      console.log(`Uploading to ${bucketName} bucket:`, filePath);
      console.log('File type:', optimizedFile.type);
      console.log('File size:', optimizedFile.size);
      
      const contentType =
        (optimizedFile.type && optimizedFile.type.startsWith("image/")
          ? optimizedFile.type
          : "image/jpeg") || "image/jpeg";
      
      try {
        console.log('Uploading file to storage...');
        const { error: uploadError, data: uploadData } = await supabase.storage
          .from(bucketName)
          .upload(filePath, optimizedFile, {
            upsert: true,
            contentType: contentType
          });

        if (uploadError) {
          console.error('Upload error:', uploadError);
          throw uploadError;
        }
        
        console.log('Upload successful, getting public URL');

        const { data: urlData } = supabase.storage
          .from(bucketName)
          .getPublicUrl(filePath);

        console.log('Public URL:', urlData.publicUrl);
        
        // Add cache-busting query parameter to force reload
        const publicUrlWithCacheBust = `${urlData.publicUrl}?t=${Date.now()}`;
        
        // Determine the correct field to update based on label and role
        let fieldToUpdate = 'avatar_url';
        
        if (userRole === 'pharmacist' && label.toLowerCase().includes('logo')) {
          fieldToUpdate = 'pharmacy_logo_url';
        } else if (userRole === 'doctor') {
          if (label.toLowerCase().includes('stamp')) {
            fieldToUpdate = 'doctor_logo_url';
          } else if (label.toLowerCase().includes('signature')) {
            fieldToUpdate = 'doctor_signature_url';
          }
        }
        
        console.log(`Updating profile with ${fieldToUpdate}:`, publicUrlWithCacheBust);
        const { error: updateError } = await supabase
          .from('profiles')
          .update({ [fieldToUpdate]: publicUrlWithCacheBust })
          .eq('id', userId);

        if (updateError) {
          console.error('Error updating profile:', updateError);
          throw updateError;
        }

        onAvatarUpdate(publicUrlWithCacheBust);
        setLocalAvatarUrl(null);

        // Update the appropriate Recoil state
        if (userRole === 'pharmacist' && label.toLowerCase().includes('logo')) {
          setPharmacyLogoUrl(publicUrlWithCacheBust);
        } else if (userRole === 'doctor') {
          if (label.toLowerCase().includes('stamp')) {
            setDoctorLogoUrl(publicUrlWithCacheBust);
          } else if (label.toLowerCase().includes('signature')) {
            setDoctorSignatureUrl(publicUrlWithCacheBust);
          } else {
            setAvatarUrl(publicUrlWithCacheBust);
          }
        } else {
          setAvatarUrl(publicUrlWithCacheBust);
        }

        await queryClient.invalidateQueries({ queryKey: ['profile'] });
        if (userId) {
          await queryClient.invalidateQueries({ queryKey: ['userProfile', userId] });
        }

        toast({
          title: "Success",
          description: `${label} updated successfully`,
        });
      } catch (uploadErr) {
        console.error('File upload error:', uploadErr);
        throw new Error(`Error uploading file: ${uploadErr.message}`);
      }
    } catch (error: any) {
      console.error('Error uploading image:', error);
      toast({
        variant: "destructive",
        title: "Error",
        description: `Failed to upload ${label}: ${error.message}`,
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

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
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

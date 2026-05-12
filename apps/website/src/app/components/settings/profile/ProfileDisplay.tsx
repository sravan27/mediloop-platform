import { useState, useRef } from "react";
import { Button } from "../../ui/button";
import { Badge } from "../../ui/badge";
import { Card } from "../../ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "../../ui/avatar";
import { supabase } from "../../../lib/supabase";
import { toast } from "sonner";
import { 
  Edit3, 
  Calendar, 
  Mail, 
  CreditCard,
  CheckCircle2,
  User,
  Camera
} from "lucide-react";

interface ProfileDisplayProps {
  profile: any;
  onEdit: () => void;
  onScanCNS: () => void;
  onAvatarUpdate: (url: string) => void;
}

export function ProfileDisplay({ profile, onEdit, onScanCNS, onAvatarUpdate }: ProfileDisplayProps) {
  const [isUploading, setIsUploading] = useState(false);
  const [showCameraOptions, setShowCameraOptions] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error("Please upload an image file");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image size should be less than 5MB");
      return;
    }

    setIsUploading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('No user found');

      const fileExt = file.name.split('.').pop();
      const fileName = `${user.id}-${Date.now()}.${fileExt}`;
      const filePath = `avatars/${fileName}`;

      const { error: uploadError, data } = await supabase.storage
        .from('avatars')
        .upload(filePath, file, { upsert: true });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('avatars')
        .getPublicUrl(filePath);

      const { error: updateError } = await supabase
        .from('profiles')
        .update({ avatar_url: publicUrl })
        .eq('id', user.id);

      if (updateError) throw updateError;

      onAvatarUpdate(publicUrl);
      toast.success("Profile picture updated successfully");
    } catch (error) {
      console.error('Error uploading avatar:', error);
      toast.error("Failed to upload profile picture");
    } finally {
      setIsUploading(false);
      setShowCameraOptions(false);
    }
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return "Not set";
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  const getInitials = (name: string) => {
    if (!name) return "U";
    const parts = name.trim().split(' ').filter(n => n.length > 0);
    if (parts.length === 0) return "U";
    if (parts.length === 1) return parts[0][0].toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  const getAvatarGradient = (name: string) => {
    if (!name) return "from-teal-500 to-blue-600";
    
    const gradients = [
      "from-violet-500 to-purple-600",
      "from-blue-500 to-cyan-600",
      "from-teal-500 to-emerald-600",
      "from-orange-500 to-red-600",
      "from-pink-500 to-rose-600",
      "from-indigo-500 to-blue-600",
      "from-emerald-500 to-teal-600",
      "from-amber-500 to-orange-600",
    ];
    
    const index = name.charCodeAt(0) % gradients.length;
    return gradients[index];
  };

  return (
    <div className="space-y-8">
      {/* Main Profile Card */}
      <Card className="bg-white rounded-3xl border border-gray-100 overflow-hidden" style={{ boxShadow: '0 2px 8px rgba(0, 0, 0, 0.06)' }}>
        
        {/* Profile Header with Avatar */}
        <div className="relative bg-gradient-to-br from-teal-50 via-blue-50 to-violet-50 px-8 py-12">
          {/* Background Pattern */}
          <div className="absolute inset-0 opacity-5" style={{
            backgroundImage: 'radial-gradient(circle at 2px 2px, rgb(20, 184, 166) 1px, transparent 0)',
            backgroundSize: '32px 32px'
          }}></div>
          
          {/* Edit Button - Top Right */}
          <div className="absolute top-6 right-6">
            <Button
              onClick={onEdit}
              variant="outline"
              className="rounded-xl"
            >
              <Edit3 className="w-4 h-4 mr-2" />
              Edit Profile
            </Button>
          </div>

          {/* Avatar and Name - Centered */}
          <div className="flex flex-col items-center relative">
            <div className="relative group mb-6">
              <div 
                className="relative cursor-pointer"
                onClick={() => setShowCameraOptions(!showCameraOptions)}
                onMouseEnter={() => setShowCameraOptions(true)}
                onMouseLeave={() => setShowCameraOptions(false)}
              >
                <Avatar className="w-32 h-32 border-4 border-white bg-white" style={{ boxShadow: '0 8px 24px rgba(0, 0, 0, 0.12)' }}>
                  <AvatarImage src={profile?.avatar_url} alt={profile?.full_name} />
                  <AvatarFallback className="bg-white">
                    <span className={`text-5xl bg-gradient-to-br ${getAvatarGradient(profile?.full_name)} bg-clip-text text-transparent`}>
                      {getInitials(profile?.full_name)}
                    </span>
                  </AvatarFallback>
                </Avatar>
                
                {/* Camera Overlay */}
                {showCameraOptions && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/40 rounded-full transition-all">
                    <div className="p-3 bg-white rounded-full shadow-lg">
                      <Camera className="w-6 h-6 text-teal-600" />
                    </div>
                  </div>
                )}
              </div>
              
              {/* FAB Edit Button */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
                disabled={isUploading}
                className="absolute bottom-0 right-0 p-3 bg-teal-600 text-white rounded-full transition-all hover:bg-teal-700 hover:scale-110 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg"
                style={{ boxShadow: '0 4px 12px rgba(20, 184, 166, 0.4)' }}
                title="Change photo"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>

            {/* Hidden file inputs */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileUpload}
              className="hidden"
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="user"
              onChange={handleFileUpload}
              className="hidden"
            />

            {/* User Name and Email */}
            <div className="text-center mb-4">
              <h3 className="text-3xl text-gray-900 mb-2">
                {profile?.full_name || <span className="text-gray-400">Name not set</span>}
              </h3>
              <p className="text-base text-gray-600">
                {profile?.email || <span className="text-gray-400">Email not set</span>}
              </p>
            </div>

            {/* Photo Upload Buttons */}
            {showCameraOptions && (
              <div 
                className="flex gap-3"
                onMouseEnter={() => setShowCameraOptions(true)}
                onMouseLeave={() => setShowCameraOptions(false)}
              >
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading}
                  className="rounded-xl bg-white text-teal-600 border-teal-200 hover:bg-teal-50"
                >
                  <Edit3 className="w-4 h-4 mr-2" />
                  {isUploading ? "Uploading..." : "Upload"}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => cameraInputRef.current?.click()}
                  disabled={isUploading}
                  className="rounded-xl bg-white text-teal-600 border-teal-200 hover:bg-teal-50"
                >
                  <Camera className="w-4 h-4 mr-2" />
                  Camera
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Personal Information Section */}
        <div className="p-8">
          <div className="flex items-center justify-between pb-6 border-b border-gray-100 mb-8">
            <div>
              <h2 className="text-2xl text-gray-900 mb-1">Personal Information</h2>
              <p className="text-sm text-gray-500">Manage your profile and account details</p>
            </div>
          </div>
          
          {/* Two-Column Grid Layout - Material Design & Ant Design Pattern */}
          <div className="grid md:grid-cols-2 gap-8">
            
            {/* Full Name Field */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-teal-50 flex items-center justify-center">
                  <User className="w-4 h-4 text-teal-600" />
                </div>
                <label className="text-sm text-gray-500">Full Name</label>
              </div>
              <p className="text-base text-gray-900 pl-10">
                {profile?.full_name || <span className="text-gray-400">Not set</span>}
              </p>
            </div>

            {/* Email Address Field */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center">
                  <Mail className="w-4 h-4 text-blue-600" />
                </div>
                <label className="text-sm text-gray-500">Email Address</label>
              </div>
              <p className="text-base text-gray-900 pl-10">
                {profile?.email || <span className="text-gray-400">Not set</span>}
              </p>
            </div>

            {/* Date of Birth Field */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-violet-50 flex items-center justify-center">
                  <Calendar className="w-4 h-4 text-violet-600" />
                </div>
                <label className="text-sm text-gray-500">Date of Birth</label>
              </div>
              <p className="text-base text-gray-900 pl-10">
                {profile?.date_of_birth ? formatDate(profile.date_of_birth) : <span className="text-gray-400">Not set</span>}
              </p>
            </div>

            {/* CNS Number Field */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-green-50 flex items-center justify-center">
                  <CreditCard className="w-4 h-4 text-green-600" />
                </div>
                <label className="text-sm text-gray-500">CNS Number</label>
              </div>
              <div className="flex items-center gap-2 pl-10">
                <p className="text-base text-gray-900">
                  {profile?.cns_number || <span className="text-gray-400">Not set</span>}
                </p>
                {profile?.cns_number && (
                  <Badge variant="secondary" className="bg-green-50 text-green-700 border-0 text-xs">
                    <CheckCircle2 className="w-3 h-3 mr-1" />
                    Verified
                  </Badge>
                )}
              </div>
            </div>

          </div>
        </div>

        {/* CNS Card Action Section */}
        <div className="px-8 py-8 bg-gradient-to-br from-gray-50 to-violet-50/30 border-t border-gray-100">
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
            <div className="flex items-start gap-4 flex-1">
              <div className="flex-shrink-0 w-12 h-12 rounded-xl bg-white flex items-center justify-center shadow-sm">
                <CreditCard className="w-6 h-6 text-violet-600" />
              </div>
              <div>
                <h5 className="text-base text-gray-900 mb-1">Health Insurance Card</h5>
                <p className="text-sm text-gray-600">
                  {profile?.cns_card_front ? "Your CNS card is stored securely" : "Add your CNS card for faster verification"}
                </p>
              </div>
            </div>
            <Button
              onClick={onScanCNS}
              className="bg-violet-600 hover:bg-violet-700 text-white rounded-xl px-6"
            >
              <CreditCard className="w-4 h-4 mr-2" />
              {profile?.cns_card_front ? "Update Card" : "Scan Card"}
            </Button>
          </div>
        </div>
      </Card>

      {/* CNS Card Display - Separate Card */}
      {profile?.cns_card_front && (
        <Card className="bg-white rounded-3xl border border-gray-100 overflow-hidden" style={{ boxShadow: '0 2px 8px rgba(0, 0, 0, 0.06)' }}>
          <div className="px-8 py-8">
            <div className="flex items-center justify-between pb-6 border-b border-gray-100 mb-8">
              <div>
                <h3 className="text-xl text-gray-900 mb-1">CNS Health Insurance Card</h3>
                <p className="text-sm text-gray-600">Your stored health insurance information</p>
              </div>
              <Badge variant="secondary" className="bg-blue-50 text-blue-700 border-0">
                <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                Verified
              </Badge>
            </div>
            
            {/* CNS Card Image Display */}
            <div className="flex justify-center">
              <div className="max-w-lg w-full">
                <div className="bg-gradient-to-br from-gray-50 to-blue-50 rounded-2xl p-6 border border-gray-200" style={{ boxShadow: '0 4px 16px rgba(0, 0, 0, 0.08)' }}>
                  <img
                    src={profile.cns_card_front}
                    alt="CNS Card"
                    className="w-full h-auto rounded-xl"
                    style={{ boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1)' }}
                  />
                </div>
              </div>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}

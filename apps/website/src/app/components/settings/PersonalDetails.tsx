import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../../lib/supabase";
import { ProfileForm } from "./profile/ProfileForm";
import { ProfileDisplay } from "./profile/ProfileDisplay";
import { DefaultAddress } from "./profile/DefaultAddress";
import { toast } from "sonner";
import CNSCardScanner from "./CNSCardScanner";
import { User, MapPin, Heart, Users as UsersIcon, Stethoscope } from "lucide-react";

export default function PersonalDetails() {
  const [isEditing, setIsEditing] = useState(false);
  const [isScanningCNS, setIsScanningCNS] = useState(false);
  const [activeTab, setActiveTab] = useState("personal-info");
  const queryClient = useQueryClient();

  const { data: profile, isLoading } = useQuery({
    queryKey: ['profile'],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('No user found');

      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();

      if (error) throw error;
      return data;
    }
  });

  const handleCNSScanComplete = async (frontImage: string, backImage: string, cardNumber: string) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast.error("No user found");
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
        .eq('id', user.id);

      if (updateError) {
        console.error('Update error:', updateError);
        toast.error("Failed to update CNS card information");
        return;
      }

      await queryClient.invalidateQueries({ queryKey: ['profile'] });
      toast.success("CNS card information updated successfully");
      setIsScanningCNS(false);
    } catch (error) {
      console.error('Error updating CNS card:', error);
      toast.error("Failed to update CNS card information");
    }
  };

  const handleAvatarUpdate = async (url: string) => {
    await queryClient.invalidateQueries({ queryKey: ['profile'] });
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-teal-600"></div>
      </div>
    );
  }

  const tabs = [
    { id: "personal-info", label: "Personal Info", icon: User },
    { id: "addresses", label: "Addresses", icon: MapPin },
    { id: "pharmacy", label: "Pharmacy", icon: Heart },
    { id: "doctor", label: "My Doctor", icon: Stethoscope },
    { id: "next-of-kin", label: "Next of Kin", icon: UsersIcon },
  ];

  return (
    <div className="space-y-6">
      {/* Tabs Navigation - Search Bar Style */}
      <div className="flex justify-center">
        <div className="bg-white rounded-full p-2 flex items-center gap-2 flex-wrap" style={{ boxShadow: '0 2px 12px rgba(0, 0, 0, 0.08)' }}>
          {tabs.map((tab, index) => {
            const Icon = tab.icon;
            return (
              <div key={tab.id} className="flex items-center gap-2">
                <button
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 sm:px-5 py-2.5 sm:py-3 flex items-center justify-center gap-2 transition-all rounded-full whitespace-nowrap ${
                    activeTab === tab.id
                      ? "text-teal-600 bg-teal-50"
                      : "text-gray-600 hover:text-gray-900 hover:bg-gray-50"
                  }`}
                >
                  <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
                  <span className="hidden sm:inline">{tab.label}</span>
                </button>
                {index < tabs.length - 1 && (
                  <div className="w-1.5 h-1.5 rounded-full bg-gray-300 hidden sm:block" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Tab Content */}
      <div>
        {activeTab === "personal-info" && (
          <div className="space-y-6">
            {isEditing ? (
              <ProfileForm
                initialData={{
                  full_name: profile?.full_name || "",
                  email: profile?.email || "",
                  date_of_birth: profile?.date_of_birth ? new Date(profile.date_of_birth) : null,
                }}
                onCancel={() => setIsEditing(false)}
                profile={profile}
              />
            ) : (
              <ProfileDisplay
                profile={profile}
                onEdit={() => setIsEditing(true)}
                onScanCNS={() => setIsScanningCNS(true)}
                onAvatarUpdate={handleAvatarUpdate}
              />
            )}

            <DefaultAddress />
          </div>
        )}

        {activeTab === "addresses" && (
          <div className="bg-white rounded-3xl p-12 border border-gray-100 text-center" style={{ boxShadow: '0 2px 8px rgba(0, 0, 0, 0.06)' }}>
            <MapPin className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <h3 className="text-xl text-gray-900 mb-2">Addresses Management</h3>
            <p className="text-gray-600">Manage all your delivery addresses here.</p>
          </div>
        )}

        {activeTab === "pharmacy" && (
          <div className="bg-white rounded-3xl p-12 border border-gray-100 text-center" style={{ boxShadow: '0 2px 8px rgba(0, 0, 0, 0.06)' }}>
            <Heart className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <h3 className="text-xl text-gray-900 mb-2">Default Pharmacy</h3>
            <p className="text-gray-600">Set your preferred pharmacy for medication delivery.</p>
          </div>
        )}

        {activeTab === "doctor" && (
          <div className="bg-white rounded-3xl p-12 border border-gray-100 text-center" style={{ boxShadow: '0 2px 8px rgba(0, 0, 0, 0.06)' }}>
            <Stethoscope className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <h3 className="text-xl text-gray-900 mb-2">My Doctor</h3>
            <p className="text-gray-600">Manage your primary care physician information.</p>
          </div>
        )}

        {activeTab === "next-of-kin" && (
          <div className="bg-white rounded-3xl p-12 border border-gray-100 text-center" style={{ boxShadow: '0 2px 8px rgba(0, 0, 0, 0.06)' }}>
            <UsersIcon className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <h3 className="text-xl text-gray-900 mb-2">Next of Kin</h3>
            <p className="text-gray-600">Emergency contact and next of kin details.</p>
          </div>
        )}
      </div>

      {isScanningCNS && (
        <CNSCardScanner
          onClose={() => setIsScanningCNS(false)}
          onScanComplete={handleCNSScanComplete}
        />
      )}
    </div>
  );
}

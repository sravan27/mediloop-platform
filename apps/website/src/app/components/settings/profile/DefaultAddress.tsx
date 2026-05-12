import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "../../../lib/supabase";
import { Button } from "../../ui/button";
import { Card } from "../../ui/card";
import { Badge } from "../../ui/badge";
import { 
  MapPin, 
  Edit3, 
  Home,
  CheckCircle2,
  Plus
} from "lucide-react";

export function DefaultAddress() {
  const [isEditing, setIsEditing] = useState(false);

  const { data: address, isLoading } = useQuery({
    queryKey: ['defaultAddress'],
    queryFn: async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('No user found');

      const { data, error } = await supabase
        .from('addresses')
        .select('*')
        .eq('user_id', user.id)
        .eq('is_default', true)
        .single();

      if (error && error.code !== 'PGRST116') throw error;
      return data;
    }
  });

  if (isLoading) {
    return (
      <Card className="bg-white rounded-3xl p-8 border border-gray-100" style={{ boxShadow: '0 2px 8px rgba(0, 0, 0, 0.06)' }}>
        <div className="flex items-center justify-center p-8">
          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-teal-600"></div>
        </div>
      </Card>
    );
  }

  return (
    <Card className="bg-white rounded-3xl p-8 border border-gray-100" style={{ boxShadow: '0 2px 8px rgba(0, 0, 0, 0.06)' }}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between pb-6 border-b border-gray-100">
          <div>
            <h2 className="text-2xl text-gray-900 mb-1">Default Address</h2>
            <p className="text-sm text-gray-500">Your primary delivery address for medications</p>
          </div>
          {address && (
            <Button
              variant="outline"
              onClick={() => {
                window.location.hash = '#patient-dashboard/addresses';
              }}
              className="rounded-xl"
            >
              <Edit3 className="w-4 h-4 mr-2" />
              Manage
            </Button>
          )}
        </div>

        {address ? (
          <div className="bg-gray-50 rounded-xl p-6 border border-gray-100">
            <div className="flex items-start gap-4">
              <div className="p-3 bg-teal-100 rounded-lg">
                <Home className="w-5 h-5 text-teal-700" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-3">
                  <h4 className="text-lg text-gray-900">{address.label || "Home"}</h4>
                  <Badge variant="secondary" className="bg-green-50 text-green-700 border-0 text-xs">
                    <CheckCircle2 className="w-3 h-3 mr-1" />
                    Default
                  </Badge>
                </div>
                
                <div className="space-y-1 text-base text-gray-700">
                  {address.street_address && (
                    <p>{address.street_address}</p>
                  )}
                  {(address.city || address.postal_code) && (
                    <p>
                      {address.postal_code && `${address.postal_code} `}
                      {address.city}
                    </p>
                  )}
                  {address.country && (
                    <p>{address.country}</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="text-center py-12">
            <div className="inline-flex p-4 bg-gray-100 rounded-full mb-4">
              <MapPin className="w-8 h-8 text-gray-400" />
            </div>
            <h3 className="text-lg text-gray-900 mb-2">No default address set</h3>
            <p className="text-sm text-gray-500 mb-6">
              Add your primary delivery address for medication orders
            </p>
            <Button
              onClick={() => {
                window.location.hash = '#patient-dashboard/addresses';
              }}
              className="bg-teal-600 hover:bg-teal-700 text-white rounded-xl"
            >
              <Plus className="w-4 h-4 mr-2" />
              Add Address
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { MapPin, Phone, Mail, Clock, UserPlus, Send } from "lucide-react";
import {
  InvitePracticeDialog,
  type InvitePracticeDoctor,
} from "@/components/doctor/InvitePracticeDialog";
import { useAuth } from "@/hooks/auth/useAuth";
import { toast } from "@/components/ui/use-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  fetchDoctorPatientConnectionsApi,
  requestDoctorConnectionAsPatientApi,
} from "@/services/clinicalApi";

/** Stable mutation error codes — only registered (Neon) doctors reach this flow. */
const CONNECT_ERR = {
  PENDING: "__CONNECT_PENDING_DUP__",
  ACCEPTED: "__CONNECT_ACCEPTED_DUP__",
  OTHER: "__CONNECT_OTHER_DUP__",
} as const;

interface Doctor {
  id: string;
  full_name: string;
  city: string | null;
  license_number: string;
  phone?: string | null;
  email?: string | null;
  hours?: string | null;
  distance?: number;
  source?: 'database' | 'overpass';
  coordinates?: { lat: number; lon: number } | null;
  address?: string;
}

interface DoctorListProps {
  doctors: Doctor[];
  isLoading: boolean;
  onConnect: (doctorId: string, source: 'database' | 'overpass') => void;
  searchCity?: string;
  variant?: 'list' | 'card';
}

const DoctorList = ({
  doctors,
  isLoading,
  onConnect,
  searchCity,
  variant = 'list',
}: DoctorListProps) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteDoctor, setInviteDoctor] = useState<InvitePracticeDoctor | null>(
    null,
  );

  const connectMutation = useMutation({
    mutationFn: async (doctorId: string) => {
      if (!user?.id) {
        throw new Error('Not authenticated');
      }

      const connections = await fetchDoctorPatientConnectionsApi();
      const existing = connections.find((c) => c.doctor_id === doctorId);
      if (existing) {
        if (existing.status === "pending") {
          throw new Error(CONNECT_ERR.PENDING);
        }
        if (existing.status === "accepted") {
          throw new Error(CONNECT_ERR.ACCEPTED);
        }
        throw new Error(CONNECT_ERR.OTHER);
      }

      const data = await requestDoctorConnectionAsPatientApi(doctorId);
      return data;
    },
    onSuccess: (data) => {
      console.log('Connection request successful:', data);
      toast({
        title: "Connection request sent",
        description:
          "This doctor is on Mediloop. They will see an in-app notification when they next use the app. " +
          "Personal email is not used for this step.",
      });
      queryClient.invalidateQueries({ queryKey: ['doctorConnections'] });
      queryClient.invalidateQueries({ queryKey: ['connectedDoctor'] });
    },
    onError: (error: Error) => {
      console.error("Connection request failed:", error);
      const msg = error.message;

      if (msg === CONNECT_ERR.PENDING) {
        toast({
          variant: "default",
          title: "Request still pending",
          description:
            "This doctor is registered on Mediloop. You already sent them a connection request; it is still waiting for their response. No new request was created.",
        });
        return;
      }
      if (msg === CONNECT_ERR.ACCEPTED) {
        toast({
          variant: "default",
          title: "Already connected",
          description:
            "You and this doctor are already linked on Mediloop. Nothing new to send.",
        });
        return;
      }
      if (msg === CONNECT_ERR.OTHER) {
        toast({
          variant: "default",
          title: "Existing connection record",
          description:
            "Mediloop already has a connection record with this doctor (for example a previous request that was declined). Check your connections list or contact support if you need to reconnect.",
        });
        return;
      }

      // Race or client cache miss: server 409 unique constraint
      if (
        msg.includes("Connection already exists for this doctor and patient") ||
        msg.includes("Connection already exists")
      ) {
        toast({
          variant: "default",
          title: "Connection already exists",
          description:
            "A link between you and this Mediloop-registered doctor is already on file. Refresh the page or open your connections list to see the current status.",
        });
        return;
      }

      toast({
        variant: "destructive",
        title: "Connection failed",
        description:
          msg || "Failed to connect to this doctor. Please try again.",
      });
    },
    onSettled: () => {
      // Always reset loading state
      console.log('Connection mutation settled');
    }
  });

  const handleConnect = async (doctorId: string, source: 'database' | 'overpass') => {
    console.log('Connect button clicked for doctor:', doctorId, 'source:', source);
    
    if (!user) {
      console.log('User not authenticated');
      toast({
        title: "Login Required",
        description: "Please login to connect with doctors.",
        variant: "destructive",
      });
      return;
    }

    if (source === 'overpass') {
      console.log('Cannot connect to overpass doctor');
      toast({
        title: "Information",
        description: "Connection requests are only available for registered doctors.",
      });
      return;
    }

    console.log('Triggering mutation for doctor:', doctorId);
    
    try {
      await connectMutation.mutateAsync(doctorId);
    } catch (error) {
      console.error('Error in handleConnect:', error);
      // Error handling is done in the mutation's onError callback
    }
  };

  const openPracticeInvite = (doctor: Doctor) => {
    if (!user) {
      toast({
        title: "Login required",
        description: "Please log in to invite a practice to join Mediloop.",
        variant: "destructive",
      });
      return;
    }
    setInviteDoctor({
      id: doctor.id,
      full_name: doctor.full_name,
      city: doctor.city,
      address: doctor.address,
      phone: doctor.phone,
      source: "overpass",
    });
    setInviteOpen(true);
  };

  if (isLoading) {
    const skeletonWrap =
      variant === 'card'
        ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4'
        : 'space-y-4';
    return (
      <div className={skeletonWrap}>
        {[1, 2, 3, 4, 5, 6].slice(0, variant === 'card' ? 6 : 3).map((i) => (
          <Card key={i}>
            <CardContent className="p-6">
              <div className="flex justify-between items-start">
                <div className="space-y-2 flex-1">
                  <Skeleton className="h-6 w-40" />
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-4 w-48" />
                </div>
                <Skeleton className="h-10 w-24" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (doctors.length === 0) {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <div className="text-gray-500">
            <MapPin className="mx-auto h-12 w-12 mb-4 text-gray-300" />
            <h3 className="text-lg font-medium mb-2">No doctors found</h3>
            <p className="text-sm">
              {searchCity 
                ? `No doctors found in ${searchCity}. Try searching in a different location.`
                : "No doctors found in your area. Try adjusting your search location."
              }
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const renderDoctorCard = (doctor: Doctor) => (
    <Card
      key={doctor.id}
      className="hover:shadow-md transition-shadow flex flex-col"
    >
      <CardContent className={variant === 'card' ? 'p-5 flex flex-col flex-1' : 'p-6'}>
        <div
          className={
            variant === 'card'
              ? 'flex flex-col gap-4 flex-1'
              : 'flex justify-between items-start'
          }
        >
          <div className="flex-1 space-y-3 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-lg font-semibold text-gray-900 truncate">
                  {doctor.full_name}
                </h3>
                {doctor.license_number && (
                  <p className="text-sm text-gray-600 line-clamp-2">
                    {doctor.license_number}
                  </p>
                )}
              </div>
              <div className="flex flex-shrink-0 flex-wrap gap-1 justify-end">
                <Badge variant={doctor.source === 'database' ? 'default' : 'secondary'}>
                  {doctor.source === 'database' ? 'Registered' : 'Listed'}
                </Badge>
                {doctor.distance !== undefined && doctor.distance !== '' && (
                  <Badge variant="outline">{doctor.distance} km away</Badge>
                )}
              </div>
            </div>

            <div
              className={
                variant === 'card'
                  ? 'space-y-2 text-sm text-gray-600'
                  : 'grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-gray-600'
              }
            >
              {doctor.city && (
                <div className="flex items-center gap-2 min-w-0">
                  <MapPin className="h-4 w-4 text-gray-400 flex-shrink-0" />
                  <span className="truncate">{doctor.city}</span>
                </div>
              )}

              {doctor.address && doctor.address !== 'Address not available' && (
                <div className="flex items-start gap-2 min-w-0">
                  <MapPin className="h-4 w-4 text-gray-400 flex-shrink-0 mt-0.5" />
                  <span className="line-clamp-2">{doctor.address}</span>
                </div>
              )}

              {doctor.phone && (
                <div className="flex items-center gap-2 min-w-0">
                  <Phone className="h-4 w-4 text-gray-400 flex-shrink-0" />
                  <span className="truncate">{doctor.phone}</span>
                </div>
              )}

              {doctor.email && (
                <div className="flex items-center gap-2 min-w-0">
                  <Mail className="h-4 w-4 text-gray-400 flex-shrink-0" />
                  <span className="truncate">{doctor.email}</span>
                </div>
              )}

              {doctor.hours && doctor.hours !== 'Hours not available' && (
                <div className="flex items-start gap-2 min-w-0">
                  <Clock className="h-4 w-4 text-gray-400 flex-shrink-0 mt-0.5" />
                  <span className="line-clamp-2">{doctor.hours}</span>
                </div>
              )}
            </div>
          </div>

          <div
            className={
              variant === 'card'
                ? 'mt-auto pt-2 flex flex-col gap-2'
                : 'ml-6 flex flex-col gap-2'
            }
          >
            {doctor.source === 'overpass' ? (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => openPracticeInvite(doctor)}
                  className={variant === 'card' ? 'w-full min-w-0' : 'min-w-[120px]'}
                >
                  <Send className="mr-2 h-4 w-4" />
                  Invite to Mediloop
                </Button>
                <p className="text-xs text-muted-foreground text-center">
                  Not on Mediloop yet — invite this practice to register.
                </p>
              </>
            ) : (
              <Button
                onClick={() =>
                  handleConnect(doctor.id, doctor.source || 'database')
                }
                disabled={
                  connectMutation.isPending &&
                  connectMutation.variables === doctor.id
                }
                className={variant === 'card' ? 'w-full min-w-0' : 'min-w-[120px]'}
              >
                <UserPlus className="mr-2 h-4 w-4" />
                {connectMutation.isPending &&
                connectMutation.variables === doctor.id
                  ? 'Connecting...'
                  : 'Connect'}
              </Button>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <>
      <div
        className={
          variant === 'card'
            ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4'
            : 'space-y-4'
        }
      >
        {doctors.map((doctor) => renderDoctorCard(doctor))}
      </div>
      <InvitePracticeDialog
        open={inviteOpen}
        onOpenChange={(open) => {
          setInviteOpen(open);
          if (!open) setInviteDoctor(null);
        }}
        doctor={inviteDoctor}
      />
    </>
  );
};

export default DoctorList;

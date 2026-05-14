
import React, { useState, useEffect, useCallback, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/auth/useAuth";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"; 
import TeleconsultationList from "@/components/teleconsultation/TeleconsultationList";
import DoctorConnectionsList from "@/components/teleconsultation/DoctorConnectionsList";
import TeleconsultationExplanation from "@/components/teleconsultation/TeleconsultationExplanation";
import DoctorAvailabilityCalendar from "@/components/teleconsultation/DoctorAvailabilityCalendar";
import AvailabilityWeeklyCalendar from "@/components/teleconsultation/AvailabilityWeeklyCalendar";
import type { Teleconsultation } from "@/types/clinical";
import { fetchTeleconsultationsApi } from "@/services/clinicalApi";

const PATIENT_SAME_DOCTOR_BOOKING_MSG =
  "You already have an active or upcoming visit with this doctor. Open My Consultations to cancel or finish it before requesting another booking with them.";

function patientHasActiveConsultationWithDoctor(
  list: Teleconsultation[],
  doctorId: string,
): boolean {
  if (!doctorId) return false;
  const now = Date.now();
  return list.some(
    (c) =>
      c.doctor_id === doctorId &&
      (c.status === "pending" || c.status === "confirmed") &&
      new Date(c.end_time).getTime() > now,
  );
}

interface TeleconsultationsViewProps {
  userRole: string | null;
}

const TeleconsultationsView: React.FC<TeleconsultationsViewProps> = ({ userRole }) => {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestParam = searchParams.get('request');
  const showHowItWorksParam = searchParams.get('howItWorks');
  
  const [view, setView] = useState<'list' | 'scheduler' | 'howItWorks' | 'weekly'>('list');
  const [selectedDoctor, setSelectedDoctor] = useState<{ id: string; name: string } | null>(null);
  const [activeTab, setActiveTab] = useState<string>("list");
  const [patientConsultationsSnapshot, setPatientConsultationsSnapshot] = useState<
    Teleconsultation[]
  >([]);

  const refreshPatientConsultationsForLimit = useCallback(async () => {
    if (userRole !== "patient") return;
    try {
      const list = await fetchTeleconsultationsApi();
      setPatientConsultationsSnapshot(list);
    } catch (e) {
      console.warn("[TeleconsultationsView] patient consultations refresh failed", e);
    }
  }, [userRole]);

  useEffect(() => {
    void refreshPatientConsultationsForLimit();
  }, [refreshPatientConsultationsForLimit, activeTab]);

  const patientBookingBlockedForSelectedDoctor = useMemo(() => {
    if (userRole !== "patient" || !selectedDoctor?.id) return false;
    return patientHasActiveConsultationWithDoctor(
      patientConsultationsSnapshot,
      selectedDoctor.id,
    );
  }, [userRole, selectedDoctor, patientConsultationsSnapshot]);
  // Set initial view based on URL parameters
  useEffect(() => {
    if (requestParam === 'new' && userRole === 'patient') {
      setView('scheduler');
      setActiveTab('scheduler');
    } else if (showHowItWorksParam === 'true') {
      setView('howItWorks');
      setActiveTab('howItWorks');
    }
  }, [requestParam, showHowItWorksParam, userRole]);

  const getViewTitle = () => {
    switch (userRole) {
      case 'patient':
        return 'Consultations';
      case 'doctor':
        return 'Virtual Appointments';
      default:
        return 'Teleconsultations';
    }
  };

  const getViewDescription = () => {
    switch (userRole) {
      case 'patient':
        return 'Request in-person visits or teleconsultations with your connected doctors, and manage upcoming sessions';
      case 'doctor':
        return 'Manage your virtual appointment schedule';
      default:
        return 'Video consultation management';
    }
  };

  const handleSelectDoctor = (doctorId: string, doctorName: string) => {
    setSelectedDoctor({ id: doctorId, name: doctorName });
    setView('scheduler');
    setActiveTab('scheduler');
  };

  const handleJoinMeeting = (consultation: Teleconsultation) => {
    void navigate(`/teleconsultation/workspace/${consultation.id}`);
  };

  const handleTabChange = (value: string) => {
    setActiveTab(value);
    switch (value) {
      case 'weekly':
        setView('weekly');
        break;
      case 'scheduler':
        setView('scheduler');
        break;
      case 'howItWorks':
        setView('howItWorks');
        break;
      default:
        setView('list');
        break;
    }
  };

  // Only doctors and pharmacists should see the weekly calendar
  const showWeeklyCalendar = userRole === 'doctor' || userRole === 'pharmacist';

  return (
    <div>
      <h1 className="text-3xl font-bold mb-2">{getViewTitle()}</h1>
      <p className="text-muted-foreground mb-6">{getViewDescription()}</p>
      
      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <TabsList className="mb-4">
          <TabsTrigger value="list">My Consultations</TabsTrigger>
          {showWeeklyCalendar && <TabsTrigger value="weekly">Weekly Calendar</TabsTrigger>}
          <TabsTrigger value="scheduler">
            {userRole === 'doctor' ? 'Availability Settings' : 'Request consultation'}
          </TabsTrigger>
          <TabsTrigger value="howItWorks">How It Works</TabsTrigger>
        </TabsList>
        
        <TabsContent value="list" className="mt-0">
          <div className="space-y-6">
            {userRole === 'patient' && (
              <div className="flex justify-between items-center">
                <h2 className="text-xl font-semibold">Your consultations</h2>
                <Button
                  onClick={() => {
                    setView("scheduler");
                    setActiveTab("scheduler");
                  }}
                >
                  Request consultation
                </Button>
              </div>
            )}
            
            <TeleconsultationList
              onJoinMeeting={handleJoinMeeting}
              onOpenWorkspace={(c) => void navigate(`/teleconsultation/workspace/${c.id}`)}
              onConsultationsMutated={
                userRole === "patient"
                  ? refreshPatientConsultationsForLimit
                  : undefined
              }
            />
          </div>
        </TabsContent>
        
        {showWeeklyCalendar && (
          <TabsContent value="weekly" className="mt-0" forceMount>
            <AvailabilityWeeklyCalendar 
              doctorId={userRole === 'doctor' ? profile?.id : undefined}
              isManagementMode={userRole === 'pharmacist'}
              onJoinTeleconsultation={(c) => void navigate(`/teleconsultation/workspace/${c.id}`)}
            />
          </TabsContent>
        )}
        
        <TabsContent value="scheduler" className="mt-0">
          {userRole === "doctor" ? (
            <DoctorAvailabilityCalendar doctorId={profile?.id || ""} />
          ) : selectedDoctor ? (
            <AvailabilityWeeklyCalendar
              doctorId={selectedDoctor.id}
              doctorName={selectedDoctor.name}
              appointmentType="both"
              patientBookingMode
              showPatientBusyKind
              allowPatientChooseAppointmentType
              patientSelfBookingDisabled={patientBookingBlockedForSelectedDoctor}
              patientSelfBookingDisabledMessage={PATIENT_SAME_DOCTOR_BOOKING_MSG}
              onPatientBookingSuccess={() => {
                void refreshPatientConsultationsForLimit();
                setView("list");
                setActiveTab("list");
              }}
              onJoinTeleconsultation={(c) => void navigate(`/teleconsultation/workspace/${c.id}`)}
              calendarTitle={`Doctor ${selectedDoctor.name} — availability calendar`}
              calendarDescription="Green: hours open for teleconsultation or in-person visits. Red: booked slots show only “Busy” for other patients; your own request shows visit type, length, and this doctor’s name. Use Request consultation or a free slot to send a request—choose tele or in-person in the form."
            />
          ) : (
            <DoctorConnectionsList onSelectDoctor={handleSelectDoctor} />
          )}
        </TabsContent>
        
        <TabsContent value="howItWorks" className="mt-0">
          <TeleconsultationExplanation />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default TeleconsultationsView;

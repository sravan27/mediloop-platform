
import React, { useState } from "react";
import { useAuth } from "@/hooks/auth/useAuth";
import type { Teleconsultation } from "@/types/clinical";
import { useConsultations } from "./hooks/useConsultations";
import EmptyState from "./EmptyState";
import ConsultationTabs from "./ConsultationTabs";
import ConsultationsLoading from "./ConsultationsLoading";
import TeleconsultationBookingDialog from "./TeleconsultationBookingDialog";
import TeleconsultationRescheduleDialog, {
  type TeleconsultationRescheduleRequesterRole,
} from "./TeleconsultationRescheduleDialog";
import { appointmentKindFromReason } from "./consultationReasonDisplay";

type RescheduleCtx = {
  consultation: Teleconsultation;
  role: TeleconsultationRescheduleRequesterRole;
};

interface TeleconsultationListProps {
  onJoinMeeting: (consultation: Teleconsultation) => void;
  onOpenWorkspace?: (consultation: Teleconsultation) => void;
  filterRole?: string;
  /** Fires after refetch when a child triggers `onConsultationsChanged` (e.g. patient cancelled). */
  onConsultationsMutated?: () => void;
}

const TeleconsultationList: React.FC<TeleconsultationListProps> = ({ 
  onJoinMeeting,
  onOpenWorkspace,
  filterRole,
  onConsultationsMutated,
}) => {
  const { profile } = useAuth();
  const [rebookConsultation, setRebookConsultation] = useState<Teleconsultation | null>(
    null,
  );
  const [rescheduleCtx, setRescheduleCtx] = useState<RescheduleCtx | null>(null);

  const {
    isLoading,
    hasConnections,
    todayConsultations,
    upcomingConsultations,
    pastConsultations,
    pendingConsultations,
    cancelledConsultations,
    refetch,
  } = useConsultations(profile?.id, filterRole);
  
  if (isLoading) {
    return <ConsultationsLoading />;
  }
  
  // Show connect with doctors message only for patients without connections
  const showConnectMessage = !hasConnections && profile?.role === 'patient';
  
  // Show empty state if no consultations and has connections
  const showEmptyState = (
    todayConsultations.length === 0 && 
    upcomingConsultations.length === 0 && 
    pastConsultations.length === 0 && 
    pendingConsultations.length === 0 &&
    cancelledConsultations.length === 0 &&
    !showConnectMessage
  );
  
  if (showConnectMessage) {
    return (
      <EmptyState
        title="Connect with Doctors"
        description="You might need to connect with a doctor first."
        buttonText="Connect with Doctors"
        buttonHref="/dashboard?view=consultations&request=new"
      >
        <p>You don&apos;t have any consultations yet. Connect with a doctor to request a visit or teleconsultation.</p>
      </EmptyState>
    );
  }
  
  if (showEmptyState) {
    return (
      <EmptyState
        title="No consultations"
        description="You don&apos;t have any consultations scheduled yet."
      >
        <p>When you have consultations scheduled, they will appear here.</p>
      </EmptyState>
    );
  }
  
  const allConsultationsEmpty = (
    todayConsultations.length === 0 && 
    upcomingConsultations.length === 0 && 
    pendingConsultations.length === 0 && 
    pastConsultations.length === 0 && 
    cancelledConsultations.length === 0
  );
  
  if (allConsultationsEmpty) {
    return null;
  }
  
  return (
    <div className="space-y-6">
      <ConsultationTabs
        todayConsultations={todayConsultations}
        upcomingConsultations={upcomingConsultations}
        pendingConsultations={pendingConsultations}
        pastConsultations={pastConsultations}
        cancelledConsultations={cancelledConsultations}
        profile={profile}
        onJoinMeeting={onJoinMeeting}
        onOpenWorkspace={onOpenWorkspace}
        onConsultationsChanged={async () => {
          await refetch();
          onConsultationsMutated?.();
        }}
        onRequestAlternativeSlot={(c) => setRebookConsultation(c)}
        onPatientRequestReschedule={
          profile?.role === "patient"
            ? (c) => setRescheduleCtx({ consultation: c, role: "patient" })
            : undefined
        }
        onDoctorRequestReschedule={
          profile?.role === "doctor"
            ? (c) => setRescheduleCtx({ consultation: c, role: "doctor" })
            : undefined
        }
      />
      <TeleconsultationRescheduleDialog
        open={!!rescheduleCtx}
        onOpenChange={(open) => {
          if (!open) setRescheduleCtx(null);
        }}
        consultation={rescheduleCtx?.consultation ?? null}
        requesterRole={rescheduleCtx?.role ?? "patient"}
        onSuccess={async () => {
          await refetch();
          onConsultationsMutated?.();
        }}
      />
      {rebookConsultation && profile?.id && profile.role === "doctor" && (
        <TeleconsultationBookingDialog
          isOpen
          onClose={() => setRebookConsultation(null)}
          doctorId={profile.id}
          patients={[
            {
              id: rebookConsultation.patient_id,
              name:
                rebookConsultation.patient?.full_name?.trim() || "Patient",
            },
          ]}
          appointmentType={appointmentKindFromReason(rebookConsultation.reason)}
          onBookingCreated={() => {
            setRebookConsultation(null);
            void refetch();
          }}
        />
      )}
    </div>
  );
};

export default TeleconsultationList;

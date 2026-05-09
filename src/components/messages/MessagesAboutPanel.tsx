import React, { useMemo } from "react";
import { useAuth } from "@/hooks/auth/useAuth";
import { useOptionalMessagesAboutState } from "@/contexts/MessagesAboutContext";
import { PatientInfoPanel } from "@/features/messages/components/PatientInfoPanel";
import {
  summaryForSelectedThread,
  threadContextFromClinical,
} from "@/features/messages/mapClinicalConversation";

/**
 * Dashboard right-hand drawer content when Messages is active — same UI as the chat-app
 * About column ({@link PatientInfoPanel}), without the demo doctor/pharmacy layout toggle.
 */
const MessagesAboutPanel: React.FC = () => {
  const { userRole, user } = useAuth();
  const { about } = useOptionalMessagesAboutState();
  const role = (userRole || "").toLowerCase();
  const selected = about?.selected ?? null;
  const pharmacyPatientName = about?.pharmacyPatientName ?? null;

  const conversation = useMemo(
    () =>
      summaryForSelectedThread(selected, {
        role,
        pharmacyPatientName,
        viewerUserId: user?.id,
      }),
    [selected, role, pharmacyPatientName, user?.id],
  );

  const threadContext = useMemo(() => threadContextFromClinical(selected), [selected]);

  return (
    <div className="min-w-0">
      <PatientInfoPanel
        context={threadContext}
        conversation={conversation}
        patientUserId={selected?.patient_user_id ?? null}
        narrow
      />
    </div>
  );
};

export default MessagesAboutPanel;

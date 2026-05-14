import React, { useEffect } from "react";
import { useParams } from "react-router-dom";
import { useTeleconsultationShell } from "@/components/teleconsultation/TeleconsultationShellContext";

/**
 * Route shell for persistent Jitsi: session is bootstrapped here; video UI is rendered by
 * {@link TeleconsultationShellOverlays}. Navigating away preserves the active session; users
 * explicitly end the call from the shell controls.
 */
const TeleconsultationWorkspacePage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { bootstrapWorkspaceSession } = useTeleconsultationShell();

  useEffect(() => {
    if (!id) return;
    void bootstrapWorkspaceSession(id);
  }, [id, bootstrapWorkspaceSession]);

  return (
    <div className="p-6 text-sm text-muted-foreground">
      Preparing teleconsultation workspace… The video layer opens above when the join window is active.
    </div>
  );
};

export default TeleconsultationWorkspacePage;

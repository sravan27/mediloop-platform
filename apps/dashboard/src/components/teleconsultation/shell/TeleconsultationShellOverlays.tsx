import React, { useCallback, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Mic, PhoneOff, Settings, Video } from "lucide-react";
import { useAuth } from "@/hooks/auth/useAuth";
import { useOptionalTeleconsultationShell } from "@/components/teleconsultation/TeleconsultationShellContext";
import JitsiConferencePanel from "@/components/teleconsultation/shell/JitsiConferencePanel";
import TeleconsultationWorkspaceRightPanel from "@/components/teleconsultation/shell/TeleconsultationWorkspaceRightPanel";
import TeleconsultationMiniCallIndicator from "@/components/teleconsultation/shell/TeleconsultationMiniCallIndicator";
import TeleconsultationSessionTimer from "@/components/teleconsultation/TeleconsultationSessionTimer";
import type { TeleconsultationJitsiJoinDetails } from "@/hooks/teleconsultation/useTeleconsultationJitsiJoin";
import { cn } from "@/lib/utils";
import { toast } from "@/components/ui/use-toast";
import { TeleconsultationDeviceSettingsDialog } from "./TeleconsultationDeviceSettingsDialog";

function patientInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || "Pt";
}

function VideoControlDock({
  executeCommand,
  onEnd,
  className,
}: {
  executeCommand: (command: string, ...args: unknown[]) => void;
  onEnd: () => void;
  className?: string;
}) {
  return (
    <div className={cn("pointer-events-none absolute inset-x-0 bottom-5 flex justify-center", className)}>
      <div className="pointer-events-auto flex items-center gap-3 rounded-full bg-black/55 px-3 py-2 shadow-lg backdrop-blur-md">
        <button
          type="button"
          title="Microphone"
          aria-label="Toggle microphone"
          className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
          onClick={() => executeCommand("toggleAudio")}
        >
          <Mic className="h-5 w-5" />
        </button>
        <button
          type="button"
          title="Camera"
          aria-label="Toggle camera"
          className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
          onClick={() => executeCommand("toggleVideo")}
        >
          <Video className="h-5 w-5" />
        </button>
        <button
          type="button"
          title="End call"
          aria-label="End call"
          className="flex h-12 w-12 items-center justify-center rounded-full bg-red-600 text-white shadow-md transition hover:bg-red-700"
          onClick={onEnd}
        >
          <PhoneOff className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}

function MiniVideoDock({
  executeCommand,
  onMaximize,
  onEnd,
}: {
  executeCommand: (command: string, ...args: unknown[]) => void;
  onMaximize: () => void;
  onEnd: () => void;
}) {
  return (
    <div className="flex shrink-0 items-center justify-center gap-2 border-t border-border/70 bg-card/95 px-2 py-2">
      <button
        type="button"
        aria-label="Toggle microphone"
        className="flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/70"
        onClick={() => executeCommand("toggleAudio")}
      >
        <Mic className="h-4 w-4" />
      </button>
      <button
        type="button"
        aria-label="Toggle camera"
        className="flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/70"
        onClick={() => executeCommand("toggleVideo")}
      >
        <Video className="h-4 w-4" />
      </button>
      <Button
        type="button"
        size="icon"
        variant="secondary"
        className="h-9 w-9 rounded-full"
        title="Maximize"
        aria-label="Maximize workspace"
        onClick={onMaximize}
      >
        <span className="text-xs font-semibold">⛶</span>
      </Button>
      <button
        type="button"
        aria-label="End call"
        className="flex h-9 w-9 items-center justify-center rounded-full bg-red-600 text-white hover:bg-red-700"
        onClick={onEnd}
      >
        <PhoneOff className="h-4 w-4" />
      </button>
    </div>
  );
}

/**
 * Persistent teleconsultation UI: full clinical workspace + doctor mini-call (spec 2026-04-21).
 */
const TeleconsultationShellOverlays: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const role = (profile?.role || "").toLowerCase();
  const isDoctor = role === "doctor";

  const shell = useOptionalTeleconsultationShell();
  if (!shell) {
    if (import.meta.env.DEV) {
      console.debug(
        "[TeleconsultationShellOverlays] no TeleconsultationShellProvider — skipping overlays",
      );
    }
    return null;
  }

  const {
    session,
    uiMode,
    executeCommand,
    startMiniAndNavigate,
    maximizeFromMini,
    endCall,
  } = shell;

  const onWorkspacePath = location.pathname.startsWith("/teleconsultation/workspace/");
  const showConference =
    !!session &&
    ((uiMode === "full" && onWorkspacePath) || uiMode === "mini");

  const [schedule, setSchedule] = useState<TeleconsultationJitsiJoinDetails | null>(null);
  const [shellVideoActive, setShellVideoActive] = useState(false);
  const [deviceSettingsOpen, setDeviceSettingsOpen] = useState(false);

  const patientName = session?.patientName?.trim() || "Patient";
  const miniParticipantName = isDoctor
    ? patientName
    : session?.doctorName?.trim() || "Doctor";

  const handleEnd = useCallback(() => {
    void endCall().then(() => {
      if (onWorkspacePath || uiMode === "mini") {
        navigate(
          isDoctor ? "/dashboard?section=teleconsultations" : "/dashboard?view=consultations",
        );
      }
    });
  }, [endCall, isDoctor, navigate, onWorkspacePath, uiMode]);

  const handleSessionTimerExpired = useCallback(() => {
    toast({
      title: "Scheduled time ended",
      description: "The teleconsultation session has reached its scheduled end.",
    });
    void handleEnd();
  }, [handleEnd]);

  const goMini = () => {
    startMiniAndNavigate(
      navigate,
      isDoctor ? "/dashboard?section=teleconsultations" : "/dashboard?view=consultations",
    );
  };

  const showMiniStrip = !!session && uiMode === "mini" && !onWorkspacePath;

  return (
    <>
      {showMiniStrip && (
        <TeleconsultationMiniCallIndicator
          className="fixed left-0 right-0 top-0 z-[190]"
          patientName={miniParticipantName}
          scheduledEnd={schedule?.endTime ?? null}
          onMaximize={() => maximizeFromMini(navigate)}
        />
      )}

      {!session || !showConference ? null : uiMode === "full" ? (
        <div className="fixed inset-0 z-[200] flex flex-col bg-background">
          <header className="flex h-14 shrink-0 items-center border-b border-border/80 bg-card px-6">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <Avatar className="h-9 w-9 border border-border/60">
                <AvatarFallback className="bg-muted text-xs font-semibold">
                  {patientInitials(patientName)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold leading-tight">{patientName}</p>
                <p className="text-xs text-muted-foreground">Teleconsultation</p>
              </div>
            </div>
            <div className="hidden shrink-0 items-center gap-3 md:flex">
              <p className="text-sm font-medium text-muted-foreground">Teleconsultation in progress</p>
              {schedule && (
                <TeleconsultationSessionTimer
                  variant="compact"
                  scheduledStart={schedule.startTime}
                  scheduledEnd={schedule.endTime}
                  onTimeExpired={handleSessionTimerExpired}
                />
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2 pl-3">
              <Button type="button" size="sm" variant="outline" className="hidden sm:inline-flex" onClick={goMini}>
                Minimize
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!shellVideoActive}
                onClick={() => setDeviceSettingsOpen(true)}
              >
                <Settings className="mr-1.5 h-4 w-4" aria-hidden />
                Settings
              </Button>
              <Button type="button" size="sm" variant="outline" disabled className="hidden lg:inline-flex">
                Record
              </Button>
              <Button type="button" size="sm" variant="destructive" onClick={handleEnd}>
                End call
              </Button>
            </div>
          </header>

          <div className="flex min-h-0 flex-1 flex-col gap-4 px-5 pb-6 pt-4 xl:flex-row">
            <section className="flex min-h-0 min-w-0 flex-[1.1_1_0%] flex-col xl:min-h-0">
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[22px] border border-border/70 bg-card p-4 shadow-md">
                <div className="relative flex min-h-0 flex-1 overflow-hidden rounded-[20px] bg-neutral-950">
                  <JitsiConferencePanel
                    teleconsultationId={session.teleconsultationId}
                    variant="full"
                    shellIntegration
                    onScheduleLoaded={setSchedule}
                    onShellVideoActive={setShellVideoActive}
                    onRequestEnd={() => {
                      navigate(
                        isDoctor
                          ? "/dashboard?section=teleconsultations"
                          : "/dashboard?view=consultations",
                      );
                    }}
                  />
                  {shellVideoActive && (
                    <VideoControlDock executeCommand={executeCommand} onEnd={handleEnd} />
                  )}
                </div>
              </div>
            </section>

            <aside
              className={cn(
                "flex min-h-0 shrink-0 flex-col",
                "w-full min-w-0 max-w-full xl:w-[clamp(420px,34vw,520px)] xl:min-w-[420px] xl:max-w-[520px]",
              )}
            >
              <TeleconsultationWorkspaceRightPanel
                session={session}
                showDoctorActions={isDoctor}
                className="min-h-0 flex-1"
              />
            </aside>
          </div>
        </div>
      ) : (
        <div
          className={cn(
            "fixed z-[200] flex w-[360px] max-w-[calc(100vw-3rem)] flex-col overflow-hidden rounded-[20px] border border-border/80 bg-card shadow-2xl",
            "bottom-6 right-6",
          )}
        >
          <div className="relative aspect-video w-full bg-neutral-950">
            <div className="absolute inset-0 flex flex-col">
              <JitsiConferencePanel
                teleconsultationId={session.teleconsultationId}
                variant="mini"
                shellIntegration
                onScheduleLoaded={setSchedule}
                onShellVideoActive={setShellVideoActive}
                onRequestEnd={() =>
                  navigate(
                    isDoctor
                      ? "/dashboard?section=teleconsultations"
                      : "/dashboard?view=consultations",
                  )
                }
              />
            </div>
            {schedule && (
              <div className="pointer-events-none absolute left-2 top-2 z-10 max-w-[70%] space-y-1">
                <p className="text-xs font-semibold text-white drop-shadow-md">{patientName}</p>
                <div className="pointer-events-auto inline-block">
                  <TeleconsultationSessionTimer
                    variant="compact"
                    scheduledStart={schedule.startTime}
                    scheduledEnd={schedule.endTime}
                    onTimeExpired={handleSessionTimerExpired}
                    className="border-white/20 bg-black/40 text-white backdrop-blur-sm [&_span]:text-white/90"
                  />
                </div>
              </div>
            )}
          </div>
          <div className="flex shrink-0 items-center justify-center border-t border-border/70 bg-card/95 px-2 py-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!shellVideoActive}
              onClick={() => setDeviceSettingsOpen(true)}
            >
              <Settings className="mr-1.5 h-4 w-4" aria-hidden />
              Settings
            </Button>
          </div>
          <MiniVideoDock
            executeCommand={executeCommand}
            onMaximize={() => maximizeFromMini(navigate)}
            onEnd={handleEnd}
          />
        </div>
      )}
      <TeleconsultationDeviceSettingsDialog
        open={deviceSettingsOpen}
        onOpenChange={setDeviceSettingsOpen}
      />
    </>
  );
};

export default TeleconsultationShellOverlays;

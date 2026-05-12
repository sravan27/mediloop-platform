import React, { useEffect, useState } from "react";
import TeleconsultationJitsiEmbed, {
  type TeleconsultationMeetChrome,
  type TeleconsultationDeviceSelection,
} from "@/components/teleconsultation/TeleconsultationJitsiEmbed";
import TeleconsultationSessionTimer from "@/components/teleconsultation/TeleconsultationSessionTimer";
import { useTeleconsultationShell } from "@/components/teleconsultation/TeleconsultationShellContext";
import { useTeleconsultationJitsiJoin } from "@/hooks/teleconsultation/useTeleconsultationJitsiJoin";
import type { TeleconsultationJitsiJoinDetails } from "@/hooks/teleconsultation/useTeleconsultationJitsiJoin";
import { toast } from "@/components/ui/use-toast";
import type { JitsiExternalApiInstance } from "@/components/teleconsultation/TeleconsultationJitsiEmbed";
import { cn } from "@/lib/utils";
import TeleconsultationDeviceSetup from "./TeleconsultationDeviceSetup";
import {
  deviceSetupSessionKey,
  loadTeleconsultationDevicePreferences,
} from "./teleconsultationDevicePreferences";

export type JitsiConferencePanelVariant = "full" | "mini";

interface JitsiConferencePanelProps {
  teleconsultationId: string;
  variant: JitsiConferencePanelVariant;
  onRequestEnd?: () => void;
  /** When true, timer is expected in the workspace shell; Jitsi uses reduced native chrome. */
  shellIntegration?: boolean;
  onScheduleLoaded?: (details: TeleconsultationJitsiJoinDetails | null) => void;
  /** True when the conference iframe should be visible (inside join window with token). */
  onShellVideoActive?: (active: boolean) => void;
}

const JitsiConferencePanel: React.FC<JitsiConferencePanelProps> = ({
  teleconsultationId,
  variant,
  onRequestEnd,
  shellIntegration = false,
  onScheduleLoaded,
  onShellVideoActive,
}) => {
  const { registerJitsiApi, registerFinalizeHandler, endCall } = useTeleconsultationShell();
  const [selectedDevices, setSelectedDevices] = useState<TeleconsultationDeviceSelection>(() =>
    loadTeleconsultationDevicePreferences(),
  );
  const [deviceSetupComplete, setDeviceSetupComplete] = useState(() => {
    if (variant === "mini") return true;
    try {
      return window.sessionStorage.getItem(deviceSetupSessionKey(teleconsultationId)) === "true";
    } catch {
      return false;
    }
  });
  const {
    phase,
    errorMessage,
    access,
    details,
    embedMounted,
    joinEarlyMs,
    now,
    runFinalize,
    onConferenceJoined,
  } = useTeleconsultationJitsiJoin(teleconsultationId, {
    joinEnabled: deviceSetupComplete,
  });

  useEffect(() => {
    setSelectedDevices(loadTeleconsultationDevicePreferences());
    if (variant === "mini") {
      setDeviceSetupComplete(true);
      return;
    }
    try {
      setDeviceSetupComplete(
        window.sessionStorage.getItem(deviceSetupSessionKey(teleconsultationId)) === "true",
      );
    } catch {
      setDeviceSetupComplete(false);
    }
  }, [teleconsultationId, variant]);

  useEffect(() => {
    registerFinalizeHandler(runFinalize);
    return () => registerFinalizeHandler(null);
  }, [registerFinalizeHandler, runFinalize]);

  useEffect(() => {
    onScheduleLoaded?.(details);
    return () => onScheduleLoaded?.(null);
  }, [details, onScheduleLoaded]);

  const waitingForWindow =
    details != null && now < details.startTime.getTime() - joinEarlyMs;
  const videoActive =
    Boolean(access && embedMounted && details && !waitingForWindow && phase !== "error");

  useEffect(() => {
    onShellVideoActive?.(videoActive);
  }, [videoActive, onShellVideoActive]);

  const handleTimeExpired = () => {
    toast({
      title: "Scheduled time ended",
      description: "The teleconsultation session has reached its scheduled end.",
    });
    void runFinalize().then(() => {
      void endCall();
      onRequestEnd?.();
    });
  };

  const meetChrome: TeleconsultationMeetChrome = shellIntegration ? "mediloop-shell" : "default";

  if (phase === "error") {
    return (
      <div
        className={cn(
          "flex flex-1 items-center justify-center bg-neutral-950/5 p-4 text-sm text-destructive",
          shellIntegration && "rounded-[20px]",
        )}
      >
        {errorMessage || "Unable to join teleconsultation."}
      </div>
    );
  }

  if (phase === "loading" || !details) {
    return (
      <div
        className={cn(
          "flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center",
          shellIntegration ? "rounded-[20px] bg-muted/40 text-foreground" : "bg-neutral-950",
        )}
      >
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        <p className="text-sm font-medium">Connecting consultation…</p>
        <p className="max-w-xs text-xs text-muted-foreground">
          Secure room opens when the scheduled window allows.
        </p>
      </div>
    );
  }

  const startMs = details.startTime.getTime();
  const waitingForWindowRender = now < startMs - joinEarlyMs;
  const showDeviceSetup = !waitingForWindowRender && !deviceSetupComplete && variant === "full";

  const minH = variant === "mini" ? "min-h-0" : "min-h-0";

  return (
    <div className={cn("flex h-full min-h-0 flex-1 flex-col bg-neutral-950", minH, shellIntegration && "rounded-[20px]")}>
      {waitingForWindowRender && (
        <div
          className={cn(
            "flex h-full min-h-0 flex-1 flex-col items-center justify-center gap-2 bg-neutral-950 p-4 text-center text-sm text-neutral-300",
            shellIntegration && "rounded-[20px]",
          )}
        >
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p>Waiting for scheduled start…</p>
        </div>
      )}
      {showDeviceSetup && (
        <TeleconsultationDeviceSetup
          onEnter={(selection) => {
            setSelectedDevices(selection);
            try {
              window.sessionStorage.setItem(deviceSetupSessionKey(teleconsultationId), "true");
            } catch {
              /* optional session flag */
            }
            setDeviceSetupComplete(true);
          }}
        />
      )}
      {!waitingForWindowRender && !showDeviceSetup && !access && (
        <div
          className={cn(
            "flex h-full min-h-0 flex-1 items-center justify-center bg-neutral-950",
            shellIntegration && "rounded-[20px]",
          )}
        >
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      )}
      {access && embedMounted && !waitingForWindowRender && (
        <>
          {!shellIntegration && (
            <div className="shrink-0">
              <TeleconsultationSessionTimer
                scheduledStart={details.startTime}
                scheduledEnd={details.endTime}
                onTimeExpired={handleTimeExpired}
              />
            </div>
          )}
          <div
            className={cn(
              "h-full min-h-0 flex-1 overflow-hidden bg-neutral-950",
              shellIntegration ? "rounded-[20px]" : "rounded-md border",
            )}
          >
            <TeleconsultationJitsiEmbed
              access={access}
              selectedDevices={selectedDevices}
              meetChrome={meetChrome}
              frameClassName={cn(variant === "mini" && "rounded-[18px]")}
              onJoined={onConferenceJoined}
              onReadyToClose={() => {
                void runFinalize().then(() => {
                  void endCall();
                  onRequestEnd?.();
                });
              }}
              onApiReady={(api: JitsiExternalApiInstance | null) => {
                registerJitsiApi(api);
              }}
            />
          </div>
        </>
      )}
    </div>
  );
};

export default JitsiConferencePanel;

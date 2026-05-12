import React, { useEffect, useMemo, useRef } from "react";
import type { TeleconsultationJitsiAccessResponse } from "@/types/clinical";
import { cn } from "@/lib/utils";

export type JitsiExternalApiInstance = {
  dispose: () => void;
  addListener: (event: string, callback: (...args: unknown[]) => void) => void;
  executeCommand?: (command: string, ...args: unknown[]) => void;
  getAvailableDevices?: () => Promise<JitsiAvailableDevices>;
  getCurrentDevices?: () => Promise<JitsiCurrentDevices>;
  isDeviceChangeAvailable?: (deviceType?: "input" | "output") => Promise<boolean>;
  isDeviceListAvailable?: () => Promise<boolean>;
  setAudioInputDevice?: (deviceLabel: string, deviceId: string) => Promise<void> | void;
  setAudioOutputDevice?: (deviceLabel: string, deviceId: string) => Promise<void> | void;
  setVideoInputDevice?: (deviceLabel: string, deviceId: string) => Promise<void> | void;
};

export type TeleconsultationMediaDevice = {
  deviceId: string;
  groupId?: string;
  kind: string;
  label?: string;
};

export type JitsiAvailableDevices = {
  audioInput?: TeleconsultationMediaDevice[];
  audioOutput?: TeleconsultationMediaDevice[];
  videoInput?: TeleconsultationMediaDevice[];
};

export type JitsiCurrentDevices = {
  audioInput?: TeleconsultationMediaDevice | null;
  audioOutput?: TeleconsultationMediaDevice | null;
  videoInput?: TeleconsultationMediaDevice | null;
};

export type TeleconsultationDeviceSelection = {
  audioInputId?: string;
  audioOutputId?: string;
  videoInputId?: string;
};

declare global {
  interface Window {
    JitsiMeetExternalAPI?: new (
      domain: string,
      options: Record<string, unknown>,
    ) => JitsiExternalApiInstance;
  }
}

function loadJitsiExternalApiScript(domain: string): Promise<void> {
  const src = `https://${domain}/external_api.js`;
  const existing = document.querySelector(`script[src="${src}"]`);
  if (existing) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load Jitsi script: ${src}`));
    document.body.appendChild(script);
  });
}

export type TeleconsultationMeetChrome = "default" | "mediloop-shell";

export interface TeleconsultationJitsiEmbedProps {
  access: TeleconsultationJitsiAccessResponse;
  onJoined?: () => void;
  onLeft?: () => void;
  onReadyToClose?: () => void;
  /** Called when the External API instance is created (and null on teardown before dispose). */
  onApiReady?: (api: JitsiExternalApiInstance | null) => void;
  /**
   * `mediloop-shell`: reduce native meeting chrome; Mediloop supplies primary controls via External API.
   * Jitsi version differences may still show some UI — we keep config conservative.
   */
  meetChrome?: TeleconsultationMeetChrome;
  /** Classes for the iframe container (not the inner Jitsi DOM). */
  frameClassName?: string;
  selectedDevices?: TeleconsultationDeviceSelection;
}

const TeleconsultationJitsiEmbed: React.FC<TeleconsultationJitsiEmbedProps> = ({
  access,
  onJoined,
  onLeft,
  onReadyToClose,
  onApiReady,
  meetChrome = "default",
  frameClassName,
  selectedDevices,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const apiRef = useRef<JitsiExternalApiInstance | null>(null);
  const onJoinedRef = useRef(onJoined);
  const onLeftRef = useRef(onLeft);
  const onReadyToCloseRef = useRef(onReadyToClose);
  const onApiReadyRef = useRef(onApiReady);
  onJoinedRef.current = onJoined;
  onLeftRef.current = onLeft;
  onReadyToCloseRef.current = onReadyToClose;
  onApiReadyRef.current = onApiReady;

  const { configOverwrite, interfaceConfigOverwrite } = useMemo(() => {
    const baseConfig: Record<string, unknown> = {
      prejoinPageEnabled: false,
      startWithAudioMuted: false,
      startWithVideoMuted: false,
    };
    const baseInterface: Record<string, unknown> = {
      MOBILE_APP_PROMO: false,
    };

    if (meetChrome === "mediloop-shell") {
      return {
        configOverwrite: {
          ...baseConfig,
          disablePolls: true,
          disableReactions: true,
          disablePrivateMessages: true,
          disableChat: true,
          hideAddRoomButton: true,
          disableInviteFunctions: true,
          disableRemoteMute: false,
          toolbarButtons: ["microphone", "camera", "hangup"],
          filmstripAlwaysVisible: false,
        },
        interfaceConfigOverwrite: {
          ...baseInterface,
          SHOW_JITSI_WATERMARK: false,
          SHOW_WATERMARK_FOR_GUESTS: false,
          SHOW_BRAND_WATERMARK: false,
          TOOLBAR_ALWAYS_VISIBLE: false,
          DEFAULT_REMOTE_DISPLAY_NAME: "Patient",
        },
      };
    }

    return {
      configOverwrite: baseConfig,
      interfaceConfigOverwrite: baseInterface,
    };
  }, [meetChrome]);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        await loadJitsiExternalApiScript(access.jitsiDomain);
        if (cancelled || !containerRef.current || !window.JitsiMeetExternalAPI) {
          return;
        }

        const api = new window.JitsiMeetExternalAPI(access.jitsiDomain, {
          roomName: access.roomName,
          jwt: access.jwt,
          parentNode: containerRef.current,
          userInfo: {
            displayName: access.displayName,
          },
          configOverwrite,
          interfaceConfigOverwrite,
        });

        apiRef.current = api;
        onApiReadyRef.current?.(api);
        if (selectedDevices?.audioInputId && typeof api.setAudioInputDevice === "function") {
          void api.setAudioInputDevice("", selectedDevices.audioInputId);
        }
        if (selectedDevices?.audioOutputId && typeof api.setAudioOutputDevice === "function") {
          void api.setAudioOutputDevice("", selectedDevices.audioOutputId);
        }
        if (selectedDevices?.videoInputId && typeof api.setVideoInputDevice === "function") {
          void api.setVideoInputDevice("", selectedDevices.videoInputId);
        }
        api.addListener("videoConferenceJoined", () => onJoinedRef.current?.());
        api.addListener("videoConferenceLeft", () => onLeftRef.current?.());
        api.addListener("readyToClose", () => onReadyToCloseRef.current?.());
      } catch (e) {
        console.error("[TeleconsultationJitsiEmbed]", e);
      }
    })();

    return () => {
      cancelled = true;
      if (apiRef.current) {
        try {
          onApiReadyRef.current?.(null);
          apiRef.current.dispose();
        } catch {
          /* ignore */
        }
        apiRef.current = null;
      }
    };
  }, [access, configOverwrite, interfaceConfigOverwrite]);

  return (
    <div
      ref={containerRef}
      className={cn(
        "h-full w-full min-h-0 overflow-hidden bg-neutral-950 [&>iframe]:h-full [&>iframe]:w-full",
        meetChrome === "mediloop-shell" ? "rounded-[20px]" : "min-h-[480px] rounded-md",
        frameClassName,
      )}
    />
  );
};

export default TeleconsultationJitsiEmbed;

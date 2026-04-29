import React, { useEffect, useRef } from "react";
import type { TeleconsultationJitsiAccessResponse } from "@/types/clinical";

export type JitsiExternalApiInstance = {
  dispose: () => void;
  addListener: (event: string, callback: (...args: unknown[]) => void) => void;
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

export interface TeleconsultationJitsiEmbedProps {
  access: TeleconsultationJitsiAccessResponse;
  onJoined?: () => void;
  onLeft?: () => void;
  onReadyToClose?: () => void;
}

/**
 * Self-hosted Jitsi via External API (iframe). Domain, room, and JWT come only from the backend.
 */
const TeleconsultationJitsiEmbed: React.FC<TeleconsultationJitsiEmbedProps> = ({
  access,
  onJoined,
  onLeft,
  onReadyToClose,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const apiRef = useRef<JitsiExternalApiInstance | null>(null);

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
          configOverwrite: {
            prejoinPageEnabled: false,
            startWithAudioMuted: false,
            startWithVideoMuted: false,
          },
          interfaceConfigOverwrite: {
            MOBILE_APP_PROMO: false,
          },
        });

        apiRef.current = api;
        api.addListener("videoConferenceJoined", () => onJoined?.());
        api.addListener("videoConferenceLeft", () => onLeft?.());
        api.addListener("readyToClose", () => onReadyToClose?.());
      } catch (e) {
        console.error("[TeleconsultationJitsiEmbed]", e);
      }
    })();

    return () => {
      cancelled = true;
      if (apiRef.current) {
        try {
          apiRef.current.dispose();
        } catch {
          /* ignore */
        }
        apiRef.current = null;
      }
    };
  }, [access, onJoined, onLeft, onReadyToClose]);

  return (
    <div
      ref={containerRef}
      className="h-full w-full min-h-[480px] bg-black rounded-md overflow-hidden"
    />
  );
};

export default TeleconsultationJitsiEmbed;

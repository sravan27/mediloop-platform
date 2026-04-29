import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import type { NavigateFunction, NavigateOptions, To } from "react-router-dom";
import { useAuth } from "@/hooks/auth/useAuth";
import { fetchTeleconsultationByIdApi } from "@/services/clinicalApi";
import type { JitsiExternalApiInstance } from "@/components/teleconsultation/TeleconsultationJitsiEmbed";

export type TeleconsultationShellSession = {
  teleconsultationId: string;
  patientName?: string;
  doctorName?: string;
};

export type TeleconsultationShellUiMode = "full" | "mini";

let leavingWorkspaceViaMini = false;

function markLeavingWorkspaceViaMini() {
  leavingWorkspaceViaMini = true;
}

export function consumeLeavingWorkspaceViaMini() {
  const v = leavingWorkspaceViaMini;
  leavingWorkspaceViaMini = false;
  return v;
}

type TeleconsultationShellContextValue = {
  session: TeleconsultationShellSession | null;
  uiMode: TeleconsultationShellUiMode;
  jitsiApiReady: boolean;
  registerFinalizeHandler: (fn: (() => Promise<void>) | null) => void;
  registerJitsiApi: (api: JitsiExternalApiInstance | null) => void;
  getJitsiApi: () => JitsiExternalApiInstance | null;
  executeCommand: (command: string, ...args: unknown[]) => void;
  bootstrapWorkspaceSession: (teleconsultationId: string) => Promise<void>;
  startMiniAndNavigate: (
    navigate: NavigateFunction,
    to: To,
    options?: NavigateOptions,
  ) => void;
  maximizeFromMini: (navigate: NavigateFunction) => void;
  endCall: () => Promise<void>;
};

const TeleconsultationShellContext = createContext<TeleconsultationShellContextValue | null>(
  null,
);

export function TeleconsultationShellProvider({ children }: { children: React.ReactNode }) {
  const { profile } = useAuth();

  const [session, setSession] = useState<TeleconsultationShellSession | null>(null);
  const [uiMode, setUiMode] = useState<TeleconsultationShellUiMode>("full");
  const [jitsiApiReady, setJitsiApiReady] = useState(false);
  const jitsiApiRef = useRef<JitsiExternalApiInstance | null>(null);
  const finalizeRef = useRef<(() => Promise<void>) | null>(null);
  const sessionRef = useRef<TeleconsultationShellSession | null>(null);
  sessionRef.current = session;

  const registerFinalizeHandler = useCallback((fn: (() => Promise<void>) | null) => {
    finalizeRef.current = fn;
  }, []);

  const registerJitsiApi = useCallback((api: JitsiExternalApiInstance | null) => {
    jitsiApiRef.current = api;
    setJitsiApiReady(Boolean(api));
  }, []);

  const getJitsiApi = useCallback(() => jitsiApiRef.current, []);

  const executeCommand = useCallback((command: string, ...args: unknown[]) => {
    const api = jitsiApiRef.current as unknown as {
      executeCommand?: (c: string, ...a: unknown[]) => void;
    } | null;
    if (api && typeof api.executeCommand === "function") {
      api.executeCommand(command, ...args);
    }
  }, []);

  const bootstrapWorkspaceSession = useCallback(async (teleconsultationId: string) => {
    if (sessionRef.current?.teleconsultationId === teleconsultationId) {
      setUiMode("full");
      return;
    }
    const tc = await fetchTeleconsultationByIdApi(teleconsultationId);
    setSession({
      teleconsultationId,
      patientName: tc.patient?.full_name,
      doctorName: tc.doctor?.full_name,
    });
    setUiMode("full");
  }, []);

  const endCall = useCallback(async () => {
    await finalizeRef.current?.();
    finalizeRef.current = null;
    jitsiApiRef.current = null;
    setJitsiApiReady(false);
    setSession(null);
    setUiMode("full");
  }, []);

  const startMiniAndNavigate = useCallback(
    (navigate: NavigateFunction, to: To, options?: NavigateOptions) => {
      if (!session) return;
      markLeavingWorkspaceViaMini();
      setUiMode("mini");
      if (options !== undefined) {
        navigate(to, options);
      } else {
        navigate(to);
      }
    },
    [session],
  );

  const maximizeFromMini = useCallback(
    (navigate: NavigateFunction) => {
      if (!session) return;
      setUiMode("full");
      navigate(`/teleconsultation/workspace/${session.teleconsultationId}`);
    },
    [session],
  );

  const value = useMemo(
    () => ({
      session,
      uiMode,
      jitsiApiReady,
      registerFinalizeHandler,
      registerJitsiApi,
      getJitsiApi,
      executeCommand,
      bootstrapWorkspaceSession,
      startMiniAndNavigate,
      maximizeFromMini,
      endCall,
    }),
    [
      session,
      uiMode,
      jitsiApiReady,
      registerFinalizeHandler,
      registerJitsiApi,
      getJitsiApi,
      executeCommand,
      bootstrapWorkspaceSession,
      startMiniAndNavigate,
      maximizeFromMini,
      endCall,
    ],
  );

  return (
    <TeleconsultationShellContext.Provider value={value}>
      {children}
    </TeleconsultationShellContext.Provider>
  );
}

export function useTeleconsultationShell() {
  const ctx = useContext(TeleconsultationShellContext);
  if (!ctx) {
    throw new Error("useTeleconsultationShell must be used within TeleconsultationShellProvider");
  }
  return ctx;
}

export function useOptionalTeleconsultationShell() {
  return useContext(TeleconsultationShellContext);
}

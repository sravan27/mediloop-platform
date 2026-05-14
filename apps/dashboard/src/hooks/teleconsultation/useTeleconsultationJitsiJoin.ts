import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/hooks/auth/useAuth";
import {
  fetchTeleconsultationByIdApi,
  patchTeleconsultationApi,
  postTeleconsultationJitsiAccessTokenApi,
  postTeleconsultationVideoSessionEndApi,
  postTeleconsultationVideoSessionStartApi,
} from "@/services/clinicalApi";
import type { TeleconsultationJitsiAccessResponse } from "@/types/clinical";

const DOCTOR_JOIN_EARLY_MS = 10 * 60 * 1000;
const PATIENT_JOIN_EARLY_MS = 60 * 1000;
const TOKEN_GRACE_AFTER_END_MS = 2 * 60 * 1000;

export type TeleconsultationJitsiJoinPhase = "loading" | "ready" | "error";

export interface TeleconsultationJitsiJoinDetails {
  startTime: Date;
  endTime: Date;
  reason: string;
}

export function useTeleconsultationJitsiJoin(
  teleconsultationId: string | null,
  options?: { joinEnabled?: boolean },
) {
  const { profile } = useAuth();
  const joinEnabled = options?.joinEnabled ?? true;
  const role = (profile?.role || "").toLowerCase();
  const joinEarlyMs = role === "doctor" ? DOCTOR_JOIN_EARLY_MS : PATIENT_JOIN_EARLY_MS;

  const [tick, setTick] = useState(0);
  const [phase, setPhase] = useState<TeleconsultationJitsiJoinPhase>("loading");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [access, setAccess] = useState<TeleconsultationJitsiAccessResponse | null>(null);
  const [details, setDetails] = useState<TeleconsultationJitsiJoinDetails | null>(null);
  const [embedMounted, setEmbedMounted] = useState(false);

  const tokenFetchStarted = useRef(false);
  const tokenFetchFailedEarly = useRef(false);
  const finalizeOnce = useRef(false);

  useEffect(() => {
    const t = window.setInterval(() => setTick((x) => x + 1), 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (!teleconsultationId) return;
    tokenFetchStarted.current = false;
    tokenFetchFailedEarly.current = false;
    finalizeOnce.current = false;
    setDetails(null);
    setPhase("loading");
    setAccess(null);
    setEmbedMounted(false);
  }, [teleconsultationId]);

  useEffect(() => {
    if (!teleconsultationId) return;
    let alive = true;
    void (async () => {
      try {
        setPhase("loading");
        setErrorMessage(null);
        const tc = await fetchTeleconsultationByIdApi(teleconsultationId);
        if (!alive) return;
        setDetails({
          startTime: new Date(tc.start_time),
          endTime: new Date(tc.end_time),
          reason: tc.reason || "Teleconsultation",
        });
        setPhase("ready");
      } catch (err) {
        if (!alive) return;
        setPhase("error");
        setErrorMessage(
          err instanceof Error ? err.message : "Failed to load teleconsultation",
        );
      }
    })();
    return () => {
      alive = false;
    };
  }, [teleconsultationId]);

  const now = Date.now();

  useEffect(() => {
    if (!joinEnabled || !teleconsultationId || !details || access || tokenFetchStarted.current) return;
    const start = details.startTime.getTime();
    const end = details.endTime.getTime();
    if (now < start - joinEarlyMs) return;
    if (now > end + TOKEN_GRACE_AFTER_END_MS) {
      if (!tokenFetchFailedEarly.current) {
        tokenFetchFailedEarly.current = true;
        setPhase("error");
        setErrorMessage(
          "The join window for this teleconsultation has closed (scheduled time has passed).",
        );
      }
      return;
    }
    tokenFetchStarted.current = true;
    void (async () => {
      try {
        const tokenPayload = await postTeleconsultationJitsiAccessTokenApi(
          teleconsultationId,
        );
        setAccess(tokenPayload);
        setEmbedMounted(true);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (
          msg.includes("Join window has not opened") ||
          msg.includes("403")
        ) {
          tokenFetchStarted.current = false;
          return;
        }
        setPhase("error");
        setErrorMessage(
          err instanceof Error ? err.message : "Failed to join teleconsultation",
        );
      }
    })();
  }, [details, access, joinEarlyMs, joinEnabled, now, teleconsultationId]);

  const runFinalize = useCallback(async () => {
    if (!teleconsultationId) return;
    if (finalizeOnce.current) return;
    finalizeOnce.current = true;
    setEmbedMounted(false);
    try {
      await postTeleconsultationVideoSessionEndApi(teleconsultationId);
    } catch (e) {
      console.warn("[useTeleconsultationJitsiJoin] video-session/end", e);
    }
    try {
      await patchTeleconsultationApi(teleconsultationId, { status: "completed" });
    } catch (e) {
      console.error("[useTeleconsultationJitsiJoin] mark completed", e);
    }
  }, [teleconsultationId]);

  const onConferenceJoined = useCallback(() => {
    if (!teleconsultationId) return;
    void postTeleconsultationVideoSessionStartApi(teleconsultationId).catch((e) =>
      console.warn("[useTeleconsultationJitsiJoin] video-session/start", e),
    );
  }, [teleconsultationId]);

  return {
    tick,
    phase,
    errorMessage,
    access,
    details,
    embedMounted,
    joinEarlyMs,
    now,
    runFinalize,
    onConferenceJoined,
  };
}

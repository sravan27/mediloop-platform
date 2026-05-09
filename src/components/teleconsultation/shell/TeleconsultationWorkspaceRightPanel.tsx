import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { format } from "date-fns";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useAuth } from "@/hooks/auth/useAuth";
import { useTeleconsultationShell } from "@/components/teleconsultation/TeleconsultationShellContext";
import type { TeleconsultationShellSession } from "@/components/teleconsultation/TeleconsultationShellContext";
import { cn } from "@/lib/utils";
import { avatarToneClassForUserId } from "@/lib/avatarTone";
import { Loader2, Mic, Paperclip, Smile, Square, Stethoscope, Trash2, Video } from "lucide-react";
import { toast } from "@/components/ui/use-toast";
import {
  fetchTeleconsultationChatMessagesApi,
  postTeleconsultationChatAudioCompleteApi,
  postTeleconsultationChatAudioPresignApi,
  postTeleconsultationChatFileCompleteApi,
  postTeleconsultationChatFilePresignApi,
  postTeleconsultationChatMessageApi,
} from "@/services/clinicalApi";
import type { TeleconsultationChatMessage } from "@/types/clinical";
import { getAccessToken, MEDILOOP_API_BASE } from "@/lib/activeContext";

interface TeleconsultationWorkspaceRightPanelProps {
  session: TeleconsultationShellSession;
  /** Mini / prescription shortcuts are doctor-only in v1. */
  showDoctorActions?: boolean;
  className?: string;
}

interface PendingAudioDraft {
  blob: Blob;
  contentType: string;
  waveform: number[];
  durationMs: number;
}

const CHAT_POLL_MS = 4000;
const CHAT_MAX_LEN = 8000;
const TYPING_IDLE_MS = 1600;

/** Must match server `chatFileContentTypeAllowed` in clinical routes. */
const TELECONSULT_CHAT_FILE_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
]);

const CHAT_QUICK_EMOJIS = [
  "😀",
  "😊",
  "🙂",
  "😂",
  "🙏",
  "👍",
  "👋",
  "❤️",
  "✅",
  "⚠️",
  "💬",
  "🩺",
  "💊",
  "🏥",
  "⭐",
  "✨",
  "🔥",
  "😮",
  "😢",
  "🎉",
  "📎",
  "📋",
  "☀️",
  "🌙",
] as const;

function formatAttachmentBytes(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10_240 ? 1 : 0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(n < 10_485_760 ? 1 : 0)} MB`;
}

function apiWsBase(): string {
  return MEDILOOP_API_BASE.replace(/^http:/i, "ws:").replace(/^https:/i, "wss:");
}

function initialsFor(name: string, fallback: string): string {
  const initials = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  return initials || fallback.slice(0, 2).toUpperCase();
}

function formatDurationMs(ms: number | null | undefined): string {
  const total = Math.max(0, Math.floor((ms ?? 0) / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/**
 * Mediloop clinical workspace (Chat / Patient / Notes / Actions).
 * Chat is persisted via our API so the clinical workspace stays available outside the Jitsi iframe.
 */
const TeleconsultationWorkspaceRightPanel: React.FC<TeleconsultationWorkspaceRightPanelProps> = ({
  session,
  showDoctorActions = false,
  className,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { profile } = useAuth();
  const { startMiniAndNavigate } = useTeleconsultationShell();
  const [notesStatus, setNotesStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [draft, setDraft] = useState("");
  const [chatMessages, setChatMessages] = useState<TeleconsultationChatMessage[]>([]);
  const [chatLoading, setChatLoading] = useState(true);
  const [chatSending, setChatSending] = useState(false);
  const [chatDraft, setChatDraft] = useState("");
  const [remoteTyping, setRemoteTyping] = useState(false);
  const [recordingAudio, setRecordingAudio] = useState(false);
  const [audioSending, setAudioSending] = useState(false);
  const [pendingAudioDraft, setPendingAudioDraft] = useState<PendingAudioDraft | null>(null);
  const [pendingAudioPreviewUrl, setPendingAudioPreviewUrl] = useState<string | null>(null);
  const [liveWaveform, setLiveWaveform] = useState<number[]>([]);
  const [recordingDurationMs, setRecordingDurationMs] = useState(0);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [attachmentSending, setAttachmentSending] = useState(false);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const chatDraftRef = useRef("");
  const chatFileInputRef = useRef<HTMLInputElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const typingIdleRef = useRef<number | null>(null);
  const remoteTypingTimerRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaChunksRef = useRef<Blob[]>([]);
  const audioStartMsRef = useRef<number>(0);
  /** True from mic pointerdown until mic pointerup/cancel; used to abort async getUserMedia if user releases early. */
  const recordingDesiredRef = useRef(false);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const waveformFrameRef = useRef<number | null>(null);
  const durationTimerRef = useRef<number | null>(null);
  const liveWaveformRef = useRef<number[]>([]);

  chatDraftRef.current = chatDraft;

  const viewerId = profile?.id ?? "";
  const viewerRole = (profile?.role || "").toLowerCase();
  const canUseClinicalWorkspace = showDoctorActions && viewerRole === "doctor";
  const canUseActions = canUseClinicalWorkspace || viewerRole === "patient";

  const loadChat = useCallback(async () => {
    try {
      const rows = await fetchTeleconsultationChatMessagesApi(session.teleconsultationId, {
        limit: 200,
      });
      setChatMessages(rows);
    } catch (e) {
      console.warn("[TeleconsultationWorkspaceRightPanel] chat load failed", e);
    } finally {
      setChatLoading(false);
    }
  }, [session.teleconsultationId]);

  useEffect(() => {
    setChatLoading(true);
    void loadChat();
    const t = window.setInterval(() => void loadChat(), CHAT_POLL_MS);
    return () => window.clearInterval(t);
  }, [loadChat]);

  useEffect(() => {
    const token = getAccessToken();
    if (!viewerId || !token) return;
    const ws = new WebSocket(
      `${apiWsBase()}/ws/notifications?userId=${encodeURIComponent(viewerId)}&token=${encodeURIComponent(token)}`,
    );
    wsRef.current = ws;
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as {
          type?: string;
          payload?: Record<string, unknown>;
        };
        if (msg.type !== "teleconsultation_typing" || !msg.payload) return;
        const tcId = String(msg.payload.teleconsultationId ?? "");
        if (tcId !== session.teleconsultationId) return;
        const senderId = String(msg.payload.senderUserId ?? "");
        if (!senderId || senderId === viewerId) return;
        const isTyping = Boolean(msg.payload.isTyping);
        setRemoteTyping(isTyping);
        if (remoteTypingTimerRef.current) {
          window.clearTimeout(remoteTypingTimerRef.current);
        }
        if (isTyping) {
          remoteTypingTimerRef.current = window.setTimeout(() => {
            setRemoteTyping(false);
          }, TYPING_IDLE_MS + 600);
        }
      } catch {
        // ignore malformed ws payloads
      }
    };
    return () => {
      if (typingIdleRef.current) window.clearTimeout(typingIdleRef.current);
      if (remoteTypingTimerRef.current) window.clearTimeout(remoteTypingTimerRef.current);
      ws.close();
      wsRef.current = null;
    };
  }, [session.teleconsultationId, viewerId]);

  const emitTyping = useCallback((isTyping: boolean) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(
      JSON.stringify({
        type: "teleconsultation_typing",
        payload: {
          teleconsultationId: session.teleconsultationId,
          isTyping,
        },
      }),
    );
  }, [session.teleconsultationId]);

  useLayoutEffect(() => {
    if (typeof listEndRef.current?.scrollIntoView === "function") {
      listEndRef.current.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [chatMessages.length]);

  const sendChat = async () => {
    const text = chatDraft.trim();
    if (!text || chatSending) return;
    if (text.length > CHAT_MAX_LEN) {
      toast({
        variant: "destructive",
        title: "Message too long",
        description: `Maximum ${CHAT_MAX_LEN} characters.`,
      });
      return;
    }
    setChatSending(true);
    try {
      await postTeleconsultationChatMessageApi(session.teleconsultationId, text);
      setChatDraft("");
      emitTyping(false);
      await loadChat();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Could not send",
        description: e instanceof Error ? e.message : "Try again in a moment.",
      });
    } finally {
      setChatSending(false);
    }
  };

  const handleChatDraftChange = (next: string) => {
    setChatDraft(next);
    emitTyping(next.trim().length > 0);
    if (typingIdleRef.current) window.clearTimeout(typingIdleRef.current);
    typingIdleRef.current = window.setTimeout(() => {
      emitTyping(false);
    }, TYPING_IDLE_MS);
  };

  const insertEmojiIntoDraft = (emoji: string) => {
    const prev = chatDraftRef.current;
    const el = chatInputRef.current;
    const start =
      el && typeof el.selectionStart === "number" ? el.selectionStart : prev.length;
    const end = el && typeof el.selectionEnd === "number" ? el.selectionEnd : prev.length;
    const next = prev.slice(0, start) + emoji + prev.slice(end);
    chatDraftRef.current = next;
    handleChatDraftChange(next);
    window.requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      const pos = start + emoji.length;
      try {
        el.setSelectionRange(pos, pos);
      } catch {
        // ignore
      }
    });
  };

  const handleChatAttachmentChange = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    ev.target.value = "";
    if (!file || attachmentSending) return;
    const ct = (file.type || "").split(";")[0]?.trim() || "";
    if (!TELECONSULT_CHAT_FILE_TYPES.has(ct)) {
      toast({
        variant: "destructive",
        title: "Unsupported file",
        description: "Use a PDF or image (JPEG, PNG, GIF, or WebP).",
      });
      return;
    }
    setAttachmentSending(true);
    try {
      const presigned = await postTeleconsultationChatFilePresignApi(session.teleconsultationId, {
        content_type: ct,
        filename: file.name,
        byte_length: file.size,
      });
      if (file.size > presigned.max_bytes) {
        throw new Error(`File exceeds ${formatAttachmentBytes(presigned.max_bytes)} limit`);
      }
      const put = await fetch(presigned.put_url, {
        method: "PUT",
        headers: { "Content-Type": presigned.content_type },
        body: file,
      });
      if (!put.ok) throw new Error(`Upload failed (${put.status})`);
      await postTeleconsultationChatFileCompleteApi(session.teleconsultationId, {
        key: presigned.key,
        content_type: presigned.content_type,
        filename: presigned.filename,
        byte_length: file.size,
      });
      await loadChat();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Could not attach file",
        description: e instanceof Error ? e.message : "Try again.",
      });
    } finally {
      setAttachmentSending(false);
    }
  };

  const sendPendingAudioDraft = useCallback(async () => {
    const draftAudio = pendingAudioDraft;
    if (!draftAudio || audioSending) return;
    setAudioSending(true);
    try {
      const presigned = await postTeleconsultationChatAudioPresignApi(session.teleconsultationId, {
        content_type: draftAudio.contentType,
      });
      if (draftAudio.blob.size > presigned.max_bytes) {
        throw new Error(`Audio exceeds ${presigned.max_bytes} bytes limit`);
      }
      const put = await fetch(presigned.put_url, {
        method: "PUT",
        headers: { "Content-Type": presigned.content_type },
        body: draftAudio.blob,
      });
      if (!put.ok) throw new Error(`Upload failed (${put.status})`);
      await postTeleconsultationChatAudioCompleteApi(session.teleconsultationId, {
        key: presigned.key,
        content_type: presigned.content_type,
        duration_ms: draftAudio.durationMs,
        waveform: draftAudio.waveform,
      });
      setPendingAudioDraft(null);
      await loadChat();
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Could not send audio",
        description: e instanceof Error ? e.message : "Try again.",
      });
    } finally {
      setAudioSending(false);
    }
  }, [audioSending, loadChat, pendingAudioDraft, session.teleconsultationId]);

  const stopAudioRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === "inactive") return;
    try {
      recorder.requestData?.();
    } catch {
      // optional API; ignore
    }
    recorder.stop();
  }, []);

  const startAudioRecording = async () => {
    if (recordingAudio || audioSending || pendingAudioDraft) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!recordingDesiredRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      mediaChunksRef.current = [];
      audioStartMsRef.current = Date.now();
      setLiveWaveform([]);
      setRecordingDurationMs(0);
      const audioContext = new AudioContext();
      audioContextRef.current = audioContext;
      const source = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyserRef.current = analyser;
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        const a = analyserRef.current;
        if (!a) return;
        a.getByteTimeDomainData(data);
        let peak = 0;
        for (let i = 0; i < data.length; i++) {
          const centered = Math.abs((data[i] - 128) / 128);
          if (centered > peak) peak = centered;
        }
        setLiveWaveform((prev) => [...prev.slice(-63), peak]);
        waveformFrameRef.current = window.requestAnimationFrame(tick);
      };
      waveformFrameRef.current = window.requestAnimationFrame(tick);
      durationTimerRef.current = window.setInterval(() => {
        setRecordingDurationMs(Math.max(0, Date.now() - audioStartMsRef.current));
      }, 120);
      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data.size > 0) mediaChunksRef.current.push(event.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (waveformFrameRef.current) {
          window.cancelAnimationFrame(waveformFrameRef.current);
          waveformFrameRef.current = null;
        }
        if (durationTimerRef.current) {
          window.clearInterval(durationTimerRef.current);
          durationTimerRef.current = null;
        }
        analyserRef.current = null;
        if (audioContextRef.current) {
          void audioContextRef.current.close();
          audioContextRef.current = null;
        }
        const blob = new Blob(mediaChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        mediaRecorderRef.current = null;
        mediaChunksRef.current = [];
        setRecordingAudio(false);
        const waveformSnapshot = liveWaveformRef.current.slice();
        setLiveWaveform([]);
        setRecordingDurationMs(0);
        if (blob.size === 0) {
          toast({
            variant: "destructive",
            title: "No audio captured",
            description: "Hold the mic a little longer, or check that the microphone is allowed for this site.",
          });
          return;
        }
        const durationMs = Math.max(0, Date.now() - audioStartMsRef.current);
        setPendingAudioDraft({
          blob,
          contentType: blob.type || "audio/webm",
          waveform: waveformSnapshot,
          durationMs,
        });
      };
      recorder.start(200);
      setRecordingAudio(true);
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Microphone unavailable",
        description: e instanceof Error ? e.message : "Allow microphone access and try again.",
      });
    }
  };

  useEffect(() => {
    liveWaveformRef.current = liveWaveform;
  }, [liveWaveform]);

  useEffect(() => {
    if (!pendingAudioDraft) {
      setPendingAudioPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(pendingAudioDraft.blob);
    setPendingAudioPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [pendingAudioDraft]);

  /**
   * End hold-to-record on any pointer up: clear desired first so late getUserMedia resolves without
   * starting a stray recorder; then stop (do not gate on React `recordingAudio` — it often lags).
   */
  useEffect(() => {
    const onPointerUp = () => {
      recordingDesiredRef.current = false;
      stopAudioRecording();
    };
    window.addEventListener("pointerup", onPointerUp);
    return () => window.removeEventListener("pointerup", onPointerUp);
  }, [stopAudioRecording]);

  useEffect(() => {
    return () => {
      if (durationTimerRef.current) window.clearInterval(durationTimerRef.current);
      if (waveformFrameRef.current) window.cancelAnimationFrame(waveformFrameRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
      if (audioContextRef.current) {
        void audioContextRef.current.close();
      }
    };
  }, []);

  const goMini = () => {
    startMiniAndNavigate(
      navigate,
      viewerRole === "doctor"
        ? "/dashboard?section=teleconsultations"
        : "/dashboard?view=consultations",
    );
  };

  const touchNotes = () => {
    if (!draft.trim()) return;
    setNotesStatus("saving");
    window.setTimeout(() => {
      setNotesStatus("saved");
      window.setTimeout(() => setNotesStatus("idle"), 1600);
    }, 400);
  };

  return (
    <div
      className={cn(
        "flex min-h-0 w-full flex-col overflow-hidden rounded-[20px] border border-border/80 bg-card shadow-md",
        className,
      )}
    >
      <Tabs defaultValue="chat" className="flex min-h-0 flex-1 flex-col gap-0">
        <div className="shrink-0 border-b border-border/70 px-2 pt-2">
          <TabsList
            className={cn(
              "grid h-12 w-full gap-1 bg-muted/40 p-1",
              canUseClinicalWorkspace ? "grid-cols-4" : canUseActions ? "grid-cols-2" : "grid-cols-1",
            )}
          >
            <TabsTrigger
              value="chat"
              className="rounded-md text-xs font-medium data-[state=active]:bg-background data-[state=active]:font-semibold data-[state=active]:shadow-sm sm:text-sm"
            >
              Chat
            </TabsTrigger>
            {canUseClinicalWorkspace && (
              <>
                <TabsTrigger
                  value="patient"
                  className="rounded-md text-xs font-medium data-[state=active]:bg-background data-[state=active]:font-semibold data-[state=active]:shadow-sm sm:text-sm"
                >
                  Patient
                </TabsTrigger>
                <TabsTrigger
                  value="notes"
                  className="rounded-md text-xs font-medium data-[state=active]:bg-background data-[state=active]:font-semibold data-[state=active]:shadow-sm sm:text-sm"
                >
                  Notes
                </TabsTrigger>
              </>
            )}
            {canUseActions && (
              <TabsTrigger
                value="actions"
                className="rounded-md text-xs font-medium data-[state=active]:bg-background data-[state=active]:font-semibold data-[state=active]:shadow-sm sm:text-sm"
              >
                Actions
              </TabsTrigger>
            )}
          </TabsList>
        </div>

        <TabsContent
          value="chat"
          className="mt-0 flex min-h-0 flex-1 flex-col px-4 pb-4 pt-3 data-[state=inactive]:hidden"
        >
          <div className="mb-3 shrink-0 border-b border-border/60 pb-2">
            <p className="text-xs font-medium text-muted-foreground">Mediloop thread</p>
            <p className="text-sm font-semibold">Teleconsultation chat</p>
          </div>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto rounded-2xl border border-border/50 bg-gradient-to-b from-muted/20 to-background p-3">
            {chatLoading && chatMessages.length === 0 && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                Loading messages…
              </div>
            )}
            {!chatLoading && chatMessages.length === 0 && (
              <p className="text-center text-sm text-muted-foreground">
                No messages yet. Say hello to start the thread.
              </p>
            )}
            {chatMessages.map((m) => {
              const senderRoleLabel =
                m.sender_role === "doctor"
                  ? "Doctor"
                  : m.sender_role === "patient"
                    ? "Patient"
                    : "Participant";
              const mine =
                (viewerId.length > 0 && m.sender_id === viewerId) ||
                (viewerRole === "doctor" && m.sender_role === "doctor") ||
                (viewerRole === "patient" && m.sender_role === "patient");
              const senderLabel = mine
                ? `You (${senderRoleLabel})`
                : `${m.sender_display_name || senderRoleLabel} (${senderRoleLabel})`;
              const senderName =
                m.sender_display_name ||
                (m.sender_role === "doctor" ? session.doctorName : session.patientName) ||
                senderRoleLabel;
              const isDoctorMessage = m.sender_role === "doctor";
              const avatarInitials = initialsFor(senderName, senderRoleLabel);
              return (
                <div
                  key={m.id}
                  className={cn(
                    "flex items-end gap-2",
                    mine ? "justify-end" : "justify-start",
                  )}
                >
                  {!mine && (
                    <Avatar className="h-8 w-8 border border-background shadow-sm">
                      <AvatarFallback
                        className={cn(
                          "text-[11px] font-semibold",
                          avatarToneClassForUserId(m.sender_id),
                        )}
                      >
                        {avatarInitials}
                      </AvatarFallback>
                    </Avatar>
                  )}
                  <div
                    className={cn(
                      "max-w-[78%] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm",
                      mine ? "rounded-br-md" : "rounded-bl-md",
                      isDoctorMessage
                        ? "bg-primary text-primary-foreground shadow-primary/20"
                        : "border border-teal-100 bg-teal-50 text-teal-950 shadow-teal-100/70 dark:border-teal-500/30 dark:bg-teal-500/15 dark:text-teal-50",
                    )}
                  >
                    <p
                      className={cn(
                        "text-[11px] font-semibold",
                        isDoctorMessage ? "text-primary-foreground/85" : "text-teal-700 dark:text-teal-200",
                      )}
                    >
                      {senderLabel}{" "}
                      <span className="font-normal opacity-75">
                        · {format(new Date(m.created_at), "HH:mm")}
                      </span>
                    </p>
                    {m.message_kind === "audio" && m.audio_url ? (
                      <div className="mt-2 space-y-1">
                        {Array.isArray(m.audio_waveform) && m.audio_waveform.length > 0 && (
                          <div className="flex h-8 items-end gap-[2px] rounded bg-black/10 px-2 py-1">
                            {m.audio_waveform.slice(-48).map((v, idx) => (
                              <span
                                key={`${m.id}-wf-${idx}`}
                                className="w-1 rounded-sm bg-current/70"
                                style={{ height: `${Math.max(12, Math.round(v * 100))}%` }}
                              />
                            ))}
                          </div>
                        )}
                        <audio controls preload="none" className="w-full">
                          <source src={m.audio_url} type={m.audio_content_type || "audio/webm"} />
                        </audio>
                        <p className="text-[10px] opacity-75">
                          {formatDurationMs(m.audio_duration_ms)}
                        </p>
                      </div>
                    ) : m.message_kind === "attachment" && m.attachment_url ? (
                      <div className="mt-2 space-y-1.5">
                        {m.attachment_content_type?.startsWith("image/") ? (
                          <a
                            href={m.attachment_url}
                            target="_blank"
                            rel="noreferrer"
                            className="block outline-none ring-offset-2 focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <img
                              src={m.attachment_url}
                              alt={m.attachment_filename || "Attachment"}
                              className={cn(
                                "max-h-52 w-full max-w-full rounded-lg border object-contain",
                                isDoctorMessage
                                  ? "border-primary-foreground/25"
                                  : "border-teal-200/80 dark:border-teal-400/30",
                              )}
                              loading="lazy"
                            />
                          </a>
                        ) : (
                          <a
                            href={m.attachment_url}
                            target="_blank"
                            rel="noreferrer"
                            className={cn(
                              "inline-flex max-w-full items-center gap-2 break-all rounded-md border px-2 py-1.5 text-xs font-medium underline-offset-2 hover:underline",
                              isDoctorMessage
                                ? "border-primary-foreground/30 bg-primary-foreground/10"
                                : "border-teal-200/90 bg-white/60 dark:border-teal-400/40 dark:bg-teal-950/20",
                            )}
                          >
                            <Paperclip className="h-3.5 w-3.5 shrink-0" aria-hidden />
                            <span>{m.attachment_filename || "Download attachment"}</span>
                          </a>
                        )}
                        {m.attachment_byte_length ? (
                          <p className="text-[10px] opacity-75">
                            {formatAttachmentBytes(m.attachment_byte_length)}
                          </p>
                        ) : null}
                      </div>
                    ) : (
                      <p className="mt-1 whitespace-pre-wrap break-words leading-relaxed">{m.body}</p>
                    )}
                  </div>
                  {mine && (
                    <Avatar className="h-8 w-8 border border-background shadow-sm">
                      <AvatarFallback
                        className={cn(
                          "text-[11px] font-semibold",
                          avatarToneClassForUserId(m.sender_id),
                        )}
                      >
                        {avatarInitials}
                      </AvatarFallback>
                    </Avatar>
                  )}
                </div>
              );
            })}
            <div ref={listEndRef} className="h-px shrink-0" aria-hidden />
          </div>
          {remoteTyping && (
            <div className="mt-2 inline-flex items-center gap-2 text-xs text-muted-foreground">
              <span>Typing</span>
              <span className="inline-flex gap-1">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.3s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground [animation-delay:-0.15s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground" />
              </span>
            </div>
          )}
          <div className="mt-3 shrink-0 border-t border-border/60 pt-3">
            {recordingAudio && (
              <div className="w-full rounded-xl border border-border/60 bg-muted/30 px-3 py-2">
                <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
                  <span>Recording... release to keep as draft</span>
                  <span>{formatDurationMs(recordingDurationMs)}</span>
                </div>
                <div className="flex h-8 items-end gap-[2px]">
                  {(liveWaveform.length > 0 ? liveWaveform : [0.05, 0.08, 0.04, 0.1]).slice(-48).map((v, idx) => (
                    <span
                      key={`live-wf-${idx}`}
                      className="w-1 rounded-sm bg-primary/80"
                      style={{ height: `${Math.max(10, Math.round(v * 100))}%` }}
                    />
                  ))}
                </div>
              </div>
            )}
            {!recordingAudio && pendingAudioDraft && (
              <div className="w-full rounded-xl border border-border/60 bg-muted/30 px-3 py-2">
                <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
                  <span>Audio draft ready</span>
                  <span>{formatDurationMs(pendingAudioDraft.durationMs)}</span>
                </div>
                <div className="mb-2 flex h-8 items-end gap-[2px]">
                  {(pendingAudioDraft.waveform.length > 0
                    ? pendingAudioDraft.waveform
                    : [0.05, 0.08, 0.04, 0.1]).slice(-48).map((v, idx) => (
                    <span
                      key={`draft-wf-${idx}`}
                      className="w-1 rounded-sm bg-primary/80"
                      style={{ height: `${Math.max(10, Math.round(v * 100))}%` }}
                    />
                  ))}
                </div>
                {pendingAudioPreviewUrl && (
                  <audio controls preload="none" className="w-full">
                    <source src={pendingAudioPreviewUrl} type={pendingAudioDraft.contentType} />
                  </audio>
                )}
              </div>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-2">
            <input
              ref={chatFileInputRef}
              type="file"
              className="hidden"
              accept="application/pdf,image/jpeg,image/png,image/gif,image/webp,.pdf,.jpg,.jpeg,.png,.gif,.webp"
              onChange={(e) => void handleChatAttachmentChange(e)}
            />
            <Popover modal={false} open={emojiPickerOpen} onOpenChange={setEmojiPickerOpen}>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  size="icon"
                  variant="outline"
                  className="shrink-0 rounded-xl"
                  disabled={recordingAudio || attachmentSending}
                  title="Emoji"
                  aria-label="Insert emoji"
                >
                  <Smile className="h-4 w-4" />
                </Button>
              </PopoverTrigger>
              <PopoverContent
                className="z-[100] w-auto border-border/80 p-2 shadow-lg"
                align="start"
                side="top"
                sideOffset={6}
                onOpenAutoFocus={(e) => e.preventDefault()}
              >
                <p className="mb-1.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                  Quick emoji
                </p>
                <div className="grid max-w-[272px] grid-cols-8 gap-0.5">
                  {CHAT_QUICK_EMOJIS.map((emo, i) => (
                    <button
                      key={`${emo}-${i}`}
                      type="button"
                      aria-label={`Insert emoji ${emo}`}
                      className="flex h-9 w-9 items-center justify-center rounded-md text-lg leading-none transition-colors hover:bg-muted"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        insertEmojiIntoDraft(emo);
                        setEmojiPickerOpen(false);
                      }}
                    >
                      {emo}
                    </button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="shrink-0 rounded-xl"
              disabled={
                attachmentSending ||
                audioSending ||
                !!pendingAudioDraft ||
                recordingAudio
              }
              title="Attach file"
              aria-label="Attach file"
              onClick={() => chatFileInputRef.current?.click()}
            >
              {attachmentSending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Paperclip className="h-4 w-4" />
              )}
            </Button>
            <Input
              ref={chatInputRef}
              value={chatDraft}
              onChange={(e) => handleChatDraftChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void sendChat();
                }
              }}
              placeholder="Type a message…"
              maxLength={CHAT_MAX_LEN}
              disabled={chatSending || recordingAudio || attachmentSending}
              className="min-w-[8rem] flex-1 rounded-xl border-border/80 bg-background"
            />
            <Button
              type="button"
              size="icon"
              variant={recordingAudio ? "destructive" : "outline"}
              className="shrink-0 rounded-xl"
              disabled={audioSending || !!pendingAudioDraft || attachmentSending}
              onPointerDown={(e) => {
                if (recordingAudio || audioSending || pendingAudioDraft) return;
                recordingDesiredRef.current = true;
                try {
                  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                } catch {
                  // ignore if capture not supported
                }
                void startAudioRecording();
              }}
              onPointerUp={(e) => {
                try {
                  const el = e.currentTarget as HTMLElement;
                  if (el.hasPointerCapture(e.pointerId)) {
                    el.releasePointerCapture(e.pointerId);
                  }
                } catch {
                  // ignore
                }
              }}
              onPointerCancel={(e) => {
                try {
                  const el = e.currentTarget as HTMLElement;
                  if (el.hasPointerCapture(e.pointerId)) {
                    el.releasePointerCapture(e.pointerId);
                  }
                } catch {
                  // ignore
                }
              }}
              title={recordingAudio ? "Release to keep draft audio" : "Hold to record audio"}
            >
              {audioSending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : recordingAudio ? (
                <Square className="h-4 w-4" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </Button>
            <Button
              type="button"
              size="sm"
              className="shrink-0 rounded-xl"
              disabled={chatSending || audioSending || attachmentSending || !chatDraft.trim()}
              onClick={() => void sendChat()}
            >
              {chatSending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Send"
              )}
            </Button>
            {pendingAudioDraft && (
              <Button
                type="button"
                size="icon"
                variant="destructive"
                className="shrink-0 rounded-xl"
                disabled={audioSending}
                onClick={() => setPendingAudioDraft(null)}
                title="Delete draft audio"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
            {pendingAudioDraft && (
              <Button
                type="button"
                size="sm"
                className="shrink-0 rounded-xl"
                disabled={audioSending}
                onClick={() => void sendPendingAudioDraft()}
              >
                {audioSending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send audio"}
              </Button>
            )}
            </div>
          </div>
        </TabsContent>

        {canUseClinicalWorkspace && (
          <>
            <TabsContent
              value="patient"
              className="mt-0 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4 pt-3 data-[state=inactive]:hidden"
            >
              {[
                { title: "Allergies", body: "No allergy data loaded for this visit." },
                { title: "Current medications", body: "Connect EHR / prescriptions in a later sprint." },
                { title: "Conditions", body: "Known conditions will list here when available." },
                { title: "Recent prescriptions", body: "Use the prescriptions section of the dashboard for now." },
                { title: "Recent teleconsultations", body: "History will appear when the timeline API is wired." },
              ].map((block) => (
                <Card key={block.title} className="rounded-2xl border-border/70 shadow-none">
                  <CardHeader className="pb-2 pt-4">
                    <CardTitle className="text-sm font-semibold">{block.title}</CardTitle>
                  </CardHeader>
                  <CardContent className="pb-4 pt-0">
                    <p className="text-sm text-muted-foreground">{block.body}</p>
                  </CardContent>
                </Card>
              ))}
            </TabsContent>

            <TabsContent
              value="notes"
              className="mt-0 flex min-h-0 flex-1 flex-col px-4 pb-4 pt-3 data-[state=inactive]:hidden"
            >
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-semibold">Consultation notes</p>
                <span className="text-xs text-muted-foreground">
                  {notesStatus === "saving" && (
                    <span className="inline-flex items-center gap-1">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Saving…
                    </span>
                  )}
                  {notesStatus === "saved" && <span>Saved</span>}
                  {notesStatus === "idle" && draft.trim().length > 0 && <span>Saved</span>}
                </span>
              </div>
              <Textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={() => {
                  if (draft.trim()) touchNotes();
                }}
                placeholder="Private notes for this session (local only until Sprint 2+)…"
                className="min-h-[220px] flex-1 resize-none rounded-2xl border-border/80 bg-background p-4 text-sm leading-relaxed"
              />
            </TabsContent>
          </>
        )}

        {canUseActions && (
          <TabsContent
            value="actions"
            className="mt-0 flex flex-col gap-3 px-4 pb-4 pt-3 data-[state=inactive]:hidden"
          >
            <Card className="rounded-2xl border-border/70 shadow-none">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Workflow</CardTitle>
                <CardDescription>Shortcuts during the call</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-2.5">
                {canUseClinicalWorkspace && (
                  <>
                    <Button
                      type="button"
                      className="h-11 w-full rounded-2xl"
                      onClick={() =>
                        startMiniAndNavigate(navigate, "/create-prescription", {
                          state: {
                            settingsReturnBase: `${location.pathname}${location.search}`,
                          },
                        })
                      }
                    >
                      <Stethoscope className="mr-2 h-4 w-4" />
                      Create prescription
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      className="h-11 w-full rounded-2xl"
                      onClick={() => startMiniAndNavigate(navigate, "/dashboard?section=patients")}
                    >
                      Open patient file
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11 w-full rounded-2xl"
                      onClick={() =>
                        toast({
                          title: "Follow-up scheduling",
                          description:
                            "This will create a new follow-up appointment or teleconsultation for this patient in a later sprint.",
                        })
                      }
                    >
                      Schedule follow-up
                    </Button>
                    <Button type="button" variant="outline" className="h-11 w-full rounded-2xl" disabled>
                      Start recording (soon)
                    </Button>
                  </>
                )}
                <Button type="button" variant="secondary" className="h-11 w-full rounded-2xl" onClick={goMini}>
                  <Video className="mr-2 h-4 w-4" />
                  Switch to mini mode
                </Button>
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
};

export default TeleconsultationWorkspaceRightPanel;

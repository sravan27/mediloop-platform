import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { format } from "date-fns";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useAuth } from "@/hooks/auth/useAuth";
import { useTeleconsultationShell } from "@/components/teleconsultation/TeleconsultationShellContext";
import type { TeleconsultationShellSession } from "@/components/teleconsultation/TeleconsultationShellContext";
import { cn } from "@/lib/utils";
import { Loader2, Stethoscope, Video } from "lucide-react";
import { toast } from "@/components/ui/use-toast";
import {
  fetchTeleconsultationChatMessagesApi,
  postTeleconsultationChatMessageApi,
} from "@/services/clinicalApi";
import type { TeleconsultationChatMessage } from "@/types/clinical";

interface TeleconsultationWorkspaceRightPanelProps {
  session: TeleconsultationShellSession;
  /** Mini / prescription shortcuts are doctor-only in v1. */
  showDoctorActions?: boolean;
  className?: string;
}

const CHAT_POLL_MS = 4000;
const CHAT_MAX_LEN = 8000;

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
  const listEndRef = useRef<HTMLDivElement | null>(null);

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
                          isDoctorMessage
                            ? "bg-primary text-primary-foreground"
                            : "bg-teal-100 text-teal-800 dark:bg-teal-500/20 dark:text-teal-100",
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
                    <p className="mt-1 whitespace-pre-wrap break-words leading-relaxed">{m.body}</p>
                  </div>
                  {mine && (
                    <Avatar className="h-8 w-8 border border-background shadow-sm">
                      <AvatarFallback
                        className={cn(
                          "text-[11px] font-semibold",
                          isDoctorMessage
                            ? "bg-primary text-primary-foreground"
                            : "bg-teal-100 text-teal-800 dark:bg-teal-500/20 dark:text-teal-100",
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
          <div className="mt-3 flex shrink-0 gap-2 border-t border-border/60 pt-3">
            <Input
              value={chatDraft}
              onChange={(e) => setChatDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void sendChat();
                }
              }}
              placeholder="Type a message…"
              maxLength={CHAT_MAX_LEN}
              disabled={chatSending}
              className="rounded-xl border-border/80 bg-background"
            />
            <Button
              type="button"
              size="sm"
              className="shrink-0 rounded-xl"
              disabled={chatSending || !chatDraft.trim()}
              onClick={() => void sendChat()}
            >
              {chatSending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send"}
            </Button>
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

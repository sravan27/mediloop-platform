import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  MessagesAboutStateContext,
  type MessagesAboutPayload,
} from "@/contexts/MessagesAboutContext";
import { useAuth } from "@/hooks/auth/useAuth";
import { cn } from "@/lib/utils";
import { requestOpenRightDrawer } from "@/lib/rightDrawerEvents";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import type {
  ClinicalDirectConversation,
  ClinicalDirectMessage,
} from "@/types/clinical";
import {
  ensureClinicalConversationApi,
  fetchClinicalConversationMessagesApi,
  fetchClinicalConversationsApi,
  fetchPharmacyPatientByIdApi,
  patchClinicalConversationReadApi,
  postClinicalConversationMessageApi,
} from "@/services/clinicalApi";
import MessagesNewConversationDialog from "@/components/messages/MessagesNewConversationDialog";
import { ConversationList, type MessagesListTab } from "@/features/messages/components/ConversationList";
import { ChatWindow } from "@/features/messages/components/ChatWindow";
import { PatientInfoPanel } from "@/features/messages/components/PatientInfoPanel";
import {
  baseSummaryFromClinical,
  summaryForSelectedThread,
  threadContextFromClinical,
  toBool,
} from "@/features/messages/mapClinicalConversation";
import type { ConversationContextUi, ConversationSummaryUi } from "@/features/messages/types";
import { isPharmacistLikeRole } from "@/utils/auth/professionalRoles";

const FAVORITES_STORAGE_KEY = "mediloop_clinical_dm_favorites_v1";

function loadFavoriteIds(): Set<string> {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return new Set();
    return new Set(arr.filter((x): x is string => typeof x === "string"));
  } catch {
    return new Set();
  }
}

function persistFavoriteIds(next: Set<string>) {
  try {
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify([...next]));
  } catch {
    /* ignore */
  }
}

const MessagesWorkspace: React.FC = () => {
  const aboutCtx = useContext(MessagesAboutStateContext);
  const setAbout =
    aboutCtx?.setAbout ??
    ((_v: MessagesAboutPayload | null) => {
      /* no drawer sync when MessagesAboutProvider is not mounted */
    });
  const { user, userRole, profile } = useAuth();
  const selfId = user?.id;
  const selfDisplayName =
    profile?.full_name?.trim() || user?.email?.trim() || "Me";
  const [searchParams, setSearchParams] = useSearchParams();
  const patientIdParam = searchParams.get("patientId")?.trim() || null;
  const conversationIdParam = searchParams.get("conversationId")?.trim() || null;
  const [conversations, setConversations] = useState<ClinicalDirectConversation[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [threadFilter, setThreadFilter] = useState("");
  const [debouncedThreadFilter, setDebouncedThreadFilter] = useState("");
  const [listTab, setListTab] = useState<MessagesListTab>("all");
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(() => loadFavoriteIds());
  const [newDialogOpen, setNewDialogOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ClinicalDirectMessage[]>([]);
  const [msgLoading, setMsgLoading] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [pharmacyPatientName, setPharmacyPatientName] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const [infoSheetOpen, setInfoSheetOpen] = useState(false);
  const [isMdUp, setIsMdUp] = useState(true);
  const [mobileFocus, setMobileFocus] = useState<"list" | "chat">("list");

  const role = (userRole || "").toLowerCase();
  const professionalSurface =
    role === "doctor" ||
    role === "pharmacist" ||
    role === "cabinet_owner" ||
    role === "doctor_owner" ||
    role === "pharmacy_owner";
  const viewerIsDoctor =
    role === "doctor" ||
    role === "cabinet_owner" ||
    role === "doctor_owner";

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedThreadFilter(threadFilter.trim()), 320);
    return () => window.clearTimeout(t);
  }, [threadFilter]);

  useEffect(() => {
    const mqMd = window.matchMedia("(min-width: 768px)");
    const sync = () => setIsMdUp(mqMd.matches);
    sync();
    mqMd.addEventListener("change", sync);
    return () => mqMd.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (!isMdUp && selectedId) setMobileFocus("chat");
  }, [selectedId, isMdUp]);

  useEffect(() => {
    if (!isMdUp && !selectedId) setMobileFocus("list");
  }, [selectedId, isMdUp]);

  const loadList = useCallback(async () => {
    setListLoading(true);
    try {
      const unreadOnly = listTab === "unread";
      const rows = await fetchClinicalConversationsApi({
        q: debouncedThreadFilter || undefined,
        unreadOnly,
      });
      setConversations(rows);
    } catch (e) {
      console.error("[messages] list", e);
      setConversations([]);
    } finally {
      setListLoading(false);
    }
  }, [debouncedThreadFilter, listTab]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const displayedConversations = useMemo(() => {
    if (listTab !== "favorites") return conversations;
    return conversations.filter((c) => favoriteIds.has(c.id));
  }, [conversations, listTab, favoriteIds]);

  const conversationSummaries = useMemo(
    () => displayedConversations.map((c) => baseSummaryFromClinical(c, selfId)),
    [displayedConversations, selfId],
  );

  const unreadBadgeCount = useMemo(() => {
    if (listTab === "unread") return conversations.length;
    return conversations.filter((c) => toBool(c.unread)).length;
  }, [conversations, listTab]);

  const selected = useMemo(
    () =>
      displayedConversations.find((c) => c.id === selectedId) ??
      conversations.find((c) => c.id === selectedId) ??
      null,
    [conversations, displayedConversations, selectedId],
  );

  const threadContext: ConversationContextUi = useMemo(() => {
    if (selected) return threadContextFromClinical(selected);
    if (selectedId && messages.length > 0) return "pharmacist_patient";
    return "doctor_patient";
  }, [selected, selectedId, messages.length]);

  const selectedSummary = useMemo((): ConversationSummaryUi | null => {
    const fromList = summaryForSelectedThread(selected, {
      role,
      pharmacyPatientName,
      viewerUserId: selfId,
    });
    if (fromList) return fromList;
    if (!selectedId || messages.length === 0) return null;
    const peerId =
      messages.find((m) => m.sender_id && m.sender_id !== selfId)?.sender_id ??
      selectedId;
    return {
      id: selectedId,
      counterpartUserId: peerId,
      patientName: "Your pharmacy",
      patientMeta: null,
      headerSubtitle: "Pharmacist–patient",
      lastMessage: messages[messages.length - 1]?.body ?? "",
      lastMessageAt: "",
      unreadCount: 0,
      isOnline: false,
    };
  }, [selected, selectedId, messages, role, pharmacyPatientName, selfId]);

  const loadMessages = useCallback(async (conversationId: string) => {
    setMsgLoading(true);
    try {
      const rows = await fetchClinicalConversationMessagesApi(conversationId, {
        limit: 80,
      });
      setMessages(rows);
      void patchClinicalConversationReadApi(conversationId);
      setConversations((prev) =>
        prev.map((c) => (c.id === conversationId ? { ...c, unread: false } : c)),
      );
    } catch (e) {
      console.error("[messages] load thread", e);
      setMessages([]);
    } finally {
      setMsgLoading(false);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    }
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      return;
    }
    void loadMessages(selectedId);
  }, [selectedId, loadMessages]);

  useEffect(() => {
    if (!selfId || !patientIdParam || !professionalSurface) return;
    let cancel = false;
    void (async () => {
      try {
        const c = await ensureClinicalConversationApi({ patientId: patientIdParam });
        if (cancel) return;
        setSelectedId(c.id);
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.delete("patientId");
            return next;
          },
          { replace: true },
        );
        await loadList();
      } catch (e) {
        console.error("[messages] ensure from patientId", e);
      }
    })();
    return () => {
      cancel = true;
    };
  }, [selfId, patientIdParam, professionalSurface, setSearchParams, loadList]);

  useEffect(() => {
    if (!conversationIdParam || !selfId) return;
    setSelectedId(conversationIdParam);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("conversationId");
        return next;
      },
      { replace: true },
    );
    void loadList();
  }, [conversationIdParam, selfId, setSearchParams, loadList]);

  useEffect(() => {
    if (!selected || !isPharmacistLikeRole(role)) {
      setPharmacyPatientName(null);
      return;
    }
    if (selected.context !== "pharmacist_patient") {
      setPharmacyPatientName(null);
      return;
    }
    let cancel = false;
    void (async () => {
      try {
        const row = await fetchPharmacyPatientByIdApi(selected.patient_user_id);
        if (!cancel) setPharmacyPatientName(row.full_name || null);
      } catch {
        if (!cancel) setPharmacyPatientName(selected.other_party_name);
      }
    })();
    return () => {
      cancel = true;
    };
  }, [selected, role]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  useEffect(() => {
    setAbout({ selected, pharmacyPatientName });
  }, [selected, pharmacyPatientName, setAbout]);

  useEffect(() => {
    return () => setAbout(null);
  }, [setAbout]);

  const onConversationReady = useCallback(
    (conversationId: string) => {
      setSelectedId(conversationId);
      setListTab("all");
      void loadList();
    },
    [loadList],
  );

  const toggleFavorite = useCallback((conversationId: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setFavoriteIds((prev) => {
      const n = new Set(prev);
      if (n.has(conversationId)) n.delete(conversationId);
      else n.add(conversationId);
      persistFavoriteIds(n);
      return n;
    });
  }, []);

  const send = async () => {
    const text = draft.trim();
    if (!selectedId || !text || sending) return;
    setSending(true);
    try {
      const m = await postClinicalConversationMessageApi(selectedId, text);
      setDraft("");
      setMessages((prev) => [...prev, m]);
      void loadList();
    } catch (e) {
      console.error("[messages] send", e);
    } finally {
      setSending(false);
    }
  };

  const emptyListHint = useMemo(() => {
    if (listTab === "favorites") {
      return "No favorite conversations yet. Star a thread in the list.";
    }
    if (professionalSurface) {
      return "No conversations yet. Tap the pen to message a patient.";
    }
    return "No conversations yet.";
  }, [listTab, professionalSurface]);

  const showListColumn = isMdUp || mobileFocus === "list";
  const showChatColumn = isMdUp || mobileFocus === "chat";

  return (
    <div className="flex h-full min-h-0 w-full flex-1 flex-col bg-white text-slate-950">
      {professionalSurface ? (
        <MessagesNewConversationDialog
          open={newDialogOpen}
          onOpenChange={setNewDialogOpen}
          role={
            role === "pharmacist" || role === "pharmacy_owner"
              ? "pharmacist"
              : "doctor"
          }
          onConversationReady={onConversationReady}
        />
      ) : null}

      <Sheet open={infoSheetOpen} onOpenChange={setInfoSheetOpen}>
        <SheetContent
          side="right"
          className="flex w-full max-w-[360px] flex-col border-l border-slate-200 p-0"
        >
          <PatientInfoPanel
            context={threadContext}
            conversation={selectedSummary}
            patientUserId={selected?.patient_user_id ?? null}
            mobile
            narrow
            onClose={() => setInfoSheetOpen(false)}
          />
        </SheetContent>
      </Sheet>

      <div
        className={cn(
          "grid min-h-0 min-w-0 flex-1 grid-cols-1 bg-white",
          "md:grid-cols-[330px_minmax(0,1fr)]",
        )}
      >
        <div
          className={cn(
            "flex min-h-0 min-w-0 flex-col border-slate-200 md:border-r",
            !showListColumn && "hidden",
          )}
        >
          <ConversationList
            conversations={conversationSummaries}
            selectedConversationId={selectedId}
            onSelect={(id) => setSelectedId(id)}
            onOpenCompose={() => setNewDialogOpen(true)}
            listTab={listTab}
            onListTabChange={setListTab}
            threadFilter={threadFilter}
            onThreadFilterChange={setThreadFilter}
            onToggleUnreadFilter={() =>
              setListTab((t) => (t === "unread" ? "all" : "unread"))
            }
            unreadBadgeCount={unreadBadgeCount}
            listLoading={listLoading}
            showCompose={professionalSurface}
            viewerIsDoctor={viewerIsDoctor}
            favoriteIds={favoriteIds}
            onToggleFavorite={toggleFavorite}
            emptyListHint={emptyListHint}
          />
        </div>

        <div
          className={cn(
            "flex min-h-0 min-w-0 flex-col md:min-h-0",
            !showChatColumn && "hidden",
          )}
        >
          <ChatWindow
            context={threadContext}
            conversation={selectedSummary}
            messages={messages}
            selfId={selfId}
            selfDisplayName={selfDisplayName}
            msgLoading={msgLoading}
            draft={draft}
            onDraftChange={setDraft}
            onSend={() => void send()}
            sending={sending}
            onOpenInfo={() => {
              if (isMdUp) {
                requestOpenRightDrawer();
              } else {
                setInfoSheetOpen(true);
              }
            }}
            onBack={!isMdUp ? () => setMobileFocus("list") : undefined}
            bottomRef={bottomRef}
          />
        </div>
      </div>
    </div>
  );
};

export default MessagesWorkspace;

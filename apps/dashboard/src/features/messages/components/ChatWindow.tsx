import React from "react";
import {
  ArrowLeft,
  Phone,
  Video,
  Info,
  MoreVertical,
  Paperclip,
  Smile,
  Send,
} from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import type { ClinicalDirectMessage } from "@/types/clinical";
import { avatarToneClassForUserId } from "@/lib/avatarTone";
import { initialsFromDisplayName } from "../initials";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useCurrentUserHeadshotUrl } from "@/hooks/user/useCurrentUserHeadshotUrl";
import type { ConversationContextUi, ConversationSummaryUi } from "../types";

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function DateDivider({ label }: { label: string }) {
  return (
    <div className="mb-6 flex items-center justify-center gap-4 text-xs font-medium text-slate-500">
      <span className="h-px w-24 bg-slate-200" />
      {label}
      <span className="h-px w-24 bg-slate-200" />
    </div>
  );
}

function IconButton({
  icon: Icon,
  onClick,
}: {
  icon: React.ElementType;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="grid h-12 w-12 place-items-center border-r border-slate-100 last:border-r-0 hover:bg-slate-50"
    >
      <Icon className="h-5 w-5 text-slate-700" />
    </button>
  );
}

function ThreadAvatar({ displayName, userId }: { displayName: string; userId: string }) {
  const initials = initialsFromDisplayName(displayName);
  return (
    <div
      className={cn(
        "relative grid h-12 w-12 shrink-0 place-items-center rounded-full text-sm font-semibold",
        avatarToneClassForUserId(userId),
      )}
    >
      {initials}
    </div>
  );
}

function SelfMessageAvatar({
  initials,
  toneClass,
}: {
  initials: string;
  toneClass: string;
}) {
  const headshotUrl = useCurrentUserHeadshotUrl();
  return (
    <Avatar className="h-9 w-9 shrink-0 border border-slate-100">
      <AvatarImage src={headshotUrl ?? undefined} alt="" className="object-cover" />
      <AvatarFallback className={cn("text-[12px] font-semibold", toneClass)}>
        {initials}
      </AvatarFallback>
    </Avatar>
  );
}

function MessageBubble({
  message,
  selfId,
  otherPartyDisplayName,
  selfDisplayName,
  peerUserId,
}: {
  message: ClinicalDirectMessage;
  selfId: string | undefined;
  otherPartyDisplayName: string;
  selfDisplayName: string;
  /** Counterparty id — fallback tone key when `sender_id` is missing so colors match thread header. */
  peerUserId: string;
}) {
  const mine = message.sender_id === selfId;
  const timeLabel = format(new Date(message.created_at), "p");
  const peerInitials = initialsFromDisplayName(otherPartyDisplayName);
  const selfInitials = initialsFromDisplayName(selfDisplayName);
  const toneUserId = mine
    ? message.sender_id
    : (message.sender_id?.trim() ? message.sender_id : peerUserId);
  const senderTone = avatarToneClassForUserId(toneUserId);
  return (
    <div className={cn("flex items-end gap-3", mine ? "justify-end" : "justify-start")}>
      {!mine ? (
        <div
          className={cn(
            "grid h-9 w-9 shrink-0 place-items-center rounded-full text-[12px] font-semibold",
            senderTone,
          )}
        >
          {peerInitials}
        </div>
      ) : null}
      <div
        className={cn(
          "max-w-[76%] whitespace-pre-line rounded-2xl px-5 py-4 text-sm leading-6 shadow-mediloop-bubble",
          mine
            ? "rounded-br-md bg-violet-50 text-slate-950"
            : "rounded-bl-md border border-slate-200 bg-white text-slate-950",
        )}
      >
        {message.body}
        <div className="mt-2 flex items-center justify-end gap-1 text-xs text-slate-500">
          {timeLabel}
          {mine ? <span className="font-bold text-violet-700">✓✓</span> : null}
        </div>
      </div>
      {mine ? (
        <SelfMessageAvatar initials={selfInitials} toneClass={senderTone} />
      ) : null}
    </div>
  );
}

type Props = {
  context: ConversationContextUi;
  conversation: ConversationSummaryUi | null;
  messages: ClinicalDirectMessage[];
  selfId: string | undefined;
  /** Logged-in user label for bubble avatars (initials). */
  selfDisplayName?: string;
  msgLoading: boolean;
  draft: string;
  onDraftChange: (v: string) => void;
  onSend: () => void;
  sending: boolean;
  onOpenInfo: () => void;
  onBack?: () => void;
  bottomRef?: React.RefObject<HTMLDivElement | null>;
};

/**
 * Center column — chat-app demo: avatar + name + teal subtitle, action chrome, scroll wall, fixed composer.
 */
export function ChatWindow({
  context,
  conversation,
  messages,
  selfId,
  selfDisplayName = "Me",
  msgLoading,
  draft,
  onDraftChange,
  onSend,
  sending,
  onOpenInfo,
  onBack,
  bottomRef,
}: Props) {
  const fallbackMeta =
    context === "doctor_patient" ? "Doctor–patient" : "Pharmacist–patient";
  const tealSubtitle =
    conversation?.headerSubtitle?.trim() ||
    conversation?.patientMeta?.trim() ||
    fallbackMeta;

  if (!conversation) {
    return (
      <main className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center bg-white text-center text-slate-500">
        <p className="text-sm font-medium text-slate-700">Select a conversation</p>
      </main>
    );
  }

  const peerUserId = conversation.counterpartUserId;
  const rows: React.ReactNode[] = [];
  let lastDay: number | null = null;
  const otherName = conversation.patientName ?? "—";
  messages.forEach((m) => {
    const d = startOfDay(new Date(m.created_at));
    const day = d.getTime();
    if (lastDay !== day) {
      lastDay = day;
      rows.push(
        <DateDivider
          key={`d-${m.id}`}
          label={format(new Date(m.created_at), "EEEE, MMM d")}
        />,
      );
    }
    rows.push(
      <MessageBubble
        key={m.id}
        message={m}
        selfId={selfId}
        otherPartyDisplayName={otherName}
        selfDisplayName={selfDisplayName}
        peerUserId={peerUserId}
      />,
    );
  });

  return (
    <main className="flex h-full min-h-0 min-w-0 flex-1 flex-col bg-white">
      <header className="flex h-[90px] shrink-0 items-center justify-between border-b border-slate-200 px-5">
        <div className="flex min-w-0 items-center gap-3">
          {onBack ? (
            <button type="button" onClick={onBack} className="grid h-10 w-10 shrink-0 place-items-center md:hidden">
              <ArrowLeft className="h-5 w-5" />
            </button>
          ) : null}
          <ThreadAvatar
            displayName={conversation.patientName}
            userId={conversation.counterpartUserId}
          />
          <div className="min-w-0">
            <p className="truncate font-bold text-slate-950">{conversation.patientName}</p>
            <p
              className={cn(
                "truncate text-sm",
                context === "doctor_patient" ? "text-emerald-600" : "text-slate-500",
              )}
            >
              {tealSubtitle}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 rounded-2xl border border-slate-200 bg-white shadow-mediloop-chrome">
          <IconButton icon={Phone} />
          <IconButton icon={Video} />
          <IconButton icon={Info} onClick={onOpenInfo} />
          <IconButton icon={MoreVertical} />
        </div>
      </header>
      <section className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-7">
        {msgLoading ? (
          <p className="py-8 text-center text-sm text-slate-500">Loading messages…</p>
        ) : messages.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">No messages yet. Say hello below.</p>
        ) : (
          <div className="mx-auto flex max-w-3xl flex-col gap-6">{rows}</div>
        )}
        <div ref={bottomRef} />
      </section>
      <footer className="shrink-0 border-t border-slate-100 bg-white px-5 py-4">
        <div className="mx-auto flex h-14 max-w-3xl items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 shadow-mediloop-input-bar">
          <Paperclip className="h-5 w-5 shrink-0 text-slate-500" aria-hidden />
          <input
            value={draft}
            onChange={(e) => onDraftChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                onSend();
              }
            }}
            placeholder="Type your message..."
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400"
            disabled={sending}
          />
          <Smile className="h-5 w-5 shrink-0 text-slate-500" aria-hidden />
          <button
            type="button"
            disabled={sending || !draft.trim()}
            onClick={onSend}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-violet-700 text-white shadow-[0_12px_26px_rgba(91,33,255,0.28)] disabled:opacity-50"
            aria-label="Send"
          >
            <Send className="h-5 w-5" />
          </button>
        </div>
      </footer>
    </main>
  );
}

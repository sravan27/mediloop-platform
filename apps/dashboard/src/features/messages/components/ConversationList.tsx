import React from "react";
import { MessageSquare, Search, SlidersHorizontal, Pencil, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { avatarPresenceDotClass, avatarToneClassForUserId } from "@/lib/avatarTone";
import { initialsFromDisplayName } from "../initials";
import type { ConversationSummaryUi } from "../types";

export type MessagesListTab = "all" | "unread" | "favorites";

type Props = {
  conversations: ConversationSummaryUi[];
  selectedConversationId: string | null;
  onSelect: (id: string) => void;
  onOpenCompose: () => void;
  listTab: MessagesListTab;
  onListTabChange: (tab: MessagesListTab) => void;
  threadFilter: string;
  onThreadFilterChange: (v: string) => void;
  onToggleUnreadFilter: () => void;
  unreadBadgeCount: number;
  listLoading?: boolean;
  mobile?: boolean;
  /** Patient surface: hide compose (pair-only professional messaging). */
  showCompose?: boolean;
  /** Role-based UI: Groups tab, search placeholder, third tab label. */
  viewerIsDoctor: boolean;
  favoriteIds?: Set<string>;
  onToggleFavorite?: (conversationId: string, e: React.MouseEvent) => void;
  emptyListHint?: string;
};

function Tab({
  children,
  active = false,
  onClick,
}: {
  children: React.ReactNode;
  active?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex h-10 items-center gap-2 rounded-xl px-4 transition",
        active
          ? "bg-white text-violet-700 shadow-[0_8px_22px_rgba(15,23,42,0.08)] ring-1 ring-slate-200"
          : "text-slate-700",
      )}
    >
      {children}
    </button>
  );
}

function Badge({ children }: { children: React.ReactNode }) {
  return (
    <span className="grid h-5 w-5 place-items-center rounded-full bg-violet-700 text-xs text-white">
      {children}
    </span>
  );
}

function ListAvatar({
  displayName,
  userId,
  online,
}: {
  displayName: string;
  userId: string;
  online?: boolean;
}) {
  const initials = initialsFromDisplayName(displayName);
  return (
    <div
      className={cn(
        "relative grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full text-sm font-semibold",
        avatarToneClassForUserId(userId),
      )}
    >
      {initials}
      {online ? (
        <span
          className={cn("absolute bottom-0.5 right-0.5 h-3.5 w-3.5", avatarPresenceDotClass)}
        />
      ) : null}
    </div>
  );
}

/**
 * Left column — markup/classes match the chat-app demo (Tailwind in source).
 */
export function ConversationList({
  conversations,
  selectedConversationId,
  onSelect,
  onOpenCompose,
  listTab,
  onListTabChange,
  threadFilter,
  onThreadFilterChange,
  onToggleUnreadFilter,
  unreadBadgeCount,
  listLoading,
  mobile = false,
  showCompose = true,
  viewerIsDoctor,
  favoriteIds,
  onToggleFavorite,
  emptyListHint,
}: Props) {
  return (
    <aside
      className={cn(
        "flex min-h-0 flex-col border-r border-slate-200 bg-white",
        mobile && "border-r-0",
      )}
    >
      <div className="shrink-0 px-5 py-7">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-slate-950">Messages</h1>
          {showCompose ? (
            <button
              type="button"
              onClick={onOpenCompose}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-violet-700 text-white shadow-[0_14px_32px_rgba(91,33,255,0.28)]"
              aria-label="New message"
            >
              <Pencil className="h-5 w-5" />
            </button>
          ) : (
            <span className="h-11 w-11 shrink-0" aria-hidden />
          )}
        </div>
        <div className="mt-5 flex gap-3">
          <div className="flex h-12 flex-1 items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 shadow-mediloop-header">
            <Search className="h-4 w-4 shrink-0 text-slate-500" />
            <input
              value={threadFilter}
              onChange={(e) => onThreadFilterChange(e.target.value)}
              className="w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
              placeholder={viewerIsDoctor ? "Search patients..." : "Search conversations..."}
            />
          </div>
          <button
            type="button"
            onClick={onToggleUnreadFilter}
            className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-slate-200 bg-white shadow-mediloop-header"
            aria-label="Toggle unread filter"
          >
            <SlidersHorizontal className="h-5 w-5 text-slate-700" />
          </button>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-4 text-sm font-semibold">
          <Tab active={listTab === "all"} onClick={() => onListTabChange("all")}>
            All
          </Tab>
          <Tab active={listTab === "unread"} onClick={() => onListTabChange("unread")}>
            Unread{" "}
            {unreadBadgeCount > 0 ? (
              <Badge>{unreadBadgeCount > 9 ? "9+" : unreadBadgeCount}</Badge>
            ) : null}
          </Tab>
          <Tab active={listTab === "favorites"} onClick={() => onListTabChange("favorites")}>
            {viewerIsDoctor ? "Favorites" : "Patients"}
          </Tab>
          {viewerIsDoctor ? (
            <button
              type="button"
              disabled
              title="Group messaging — coming in a later phase (pair-only DMs today)"
              className="flex h-10 cursor-not-allowed items-center gap-2 rounded-xl px-4 text-slate-400 opacity-70"
            >
              Groups
            </button>
          ) : null}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {listLoading ? (
          <p className="py-8 text-center text-sm text-slate-500">Loading conversations…</p>
        ) : conversations.length === 0 ? (
          <div className="px-2 py-10 text-center text-sm text-slate-500">
            <MessageSquare className="mx-auto mb-3 h-9 w-9 text-primary/35" />
            {emptyListHint ?? "No conversations yet."}
          </div>
        ) : (
          conversations.map((c) => {
            const active = c.id === selectedConversationId;
            const fav = favoriteIds?.has(c.id) ?? false;
            return (
              <div
                key={c.id}
                className={cn(
                  "relative mb-2 flex w-full items-stretch rounded-2xl transition",
                  active
                    ? "bg-violet-50 shadow-mediloop-active-thread"
                    : "hover:bg-slate-50",
                )}
              >
                <button
                  type="button"
                  onClick={() => onSelect(c.id)}
                  className="flex min-w-0 flex-1 gap-3 rounded-2xl p-3 pr-2 text-left"
                >
                  <ListAvatar
                    displayName={c.patientName}
                    userId={c.counterpartUserId}
                    online={c.isOnline}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <p className="truncate text-[15px] font-bold text-slate-950">{c.patientName}</p>
                      <span className="shrink-0 text-xs text-slate-500">{c.lastMessageAt}</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm leading-5 text-slate-600">{c.lastMessage}</p>
                  </div>
                </button>
                {onToggleFavorite ? (
                  <button
                    type="button"
                    className={cn(
                      "flex w-10 shrink-0 items-center justify-center rounded-r-2xl border-l border-transparent hover:bg-slate-100/80",
                      fav && "text-amber-500",
                    )}
                    aria-label={fav ? "Remove from favorites" : "Add to favorites"}
                    onClick={(e) => onToggleFavorite(c.id, e)}
                  >
                    <Star className={cn("h-4 w-4", fav && "fill-amber-400 text-amber-500")} />
                  </button>
                ) : null}
                {c.unreadCount > 0 ? (
                  <span
                    className={cn(
                      "pointer-events-none absolute bottom-3 grid h-6 w-6 place-items-center rounded-full bg-violet-700 text-xs font-bold text-white",
                      onToggleFavorite ? "right-12" : "right-4",
                    )}
                  >
                    {c.unreadCount > 9 ? "9+" : c.unreadCount}
                  </span>
                ) : null}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}

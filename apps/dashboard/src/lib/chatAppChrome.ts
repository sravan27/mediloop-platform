import { cn } from "@/lib/utils";

/**
 * Visual tokens aligned with the in-app chat / messaging UI (see `MessagesWorkspace`,
 * `TeleconsultationWorkspaceRightPanel`, and mobile `MessagingScreen` card shadows).
 */

export const CHAT_APP_SOFT_SHADOW = "shadow-[0_8px_32px_rgba(15,23,42,0.1)]";
export const CHAT_APP_SOFT_SHADOW_LG = "shadow-[0_10px_28px_rgba(15,23,42,0.06)]";
export const CHAT_APP_SOFT_SHADOW_HOVER = "hover:shadow-[0_14px_40px_rgba(15,23,42,0.12)]";

/** Header / top bar: icon buttons and compact controls (language, currency, cart, bell, etc.) */
export const chatAppHeaderControlClass = cn(
  "rounded-xl border border-slate-200/90 bg-white",
  CHAT_APP_SOFT_SHADOW_LG,
  "transition-shadow",
  CHAT_APP_SOFT_SHADOW_HOVER,
);

/**
 * Square header icon control — matches messages demo `TopBar` (h-12, rounded-2xl, border, shadow-sm).
 */
export const chatAppHeaderIconButtonClass = cn(
  "grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-slate-200 bg-white p-0 shadow-sm",
  "transition-colors hover:bg-slate-50",
);

/** Main app left navigation — solid white column (match chat-app reference). */
export const chatAppSidebarShellClass = cn(
  "border-r border-slate-100/80",
  "bg-white",
  "shadow-[6px_0_36px_-8px_rgba(15,23,42,0.12)]",
);

/** Brand / logo strip inside sidebar */
export const chatAppSidebarBrandCardClass = cn(
  "rounded-2xl border border-slate-100/90 bg-white/95 px-3 py-2.5",
  CHAT_APP_SOFT_SHADOW,
);

/** Active nav row — messages demo: violet wash + primary inset bar. */
export const chatAppSidebarNavActiveClass =
  "bg-violet-50 font-medium text-violet-700 shadow-[inset_4px_0_0_#5B21FF]";

/** Base row layout — demo `Sidebar` nav buttons. */
export const chatAppSidebarNavRowClass =
  "flex h-14 w-full min-w-0 items-center gap-4 rounded-2xl px-4 text-[15px] font-medium transition-colors";

export const chatAppSidebarNavInactiveClass = "text-slate-700 hover:bg-slate-50";

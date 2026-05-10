/**
 * UI types for the chat-app layout (pair-only 1:1 threads — see migration_046).
 * Group messaging is not in DB/API yet; "Groups" tab is placeholder until a future phase.
 */

export type ConversationContextUi = "doctor_patient" | "pharmacist_patient";

/** Row in ConversationList — mapped from ClinicalDirectConversation */
export interface ConversationSummaryUi {
  id: string;
  /** Counterparty auth user id — stable key for per-user avatar color. */
  counterpartUserId: string;
  patientName: string;
  patientMeta?: string | null;
  /** Subtitle under name in chat header (e.g. age • gender); teal line in mock. */
  headerSubtitle?: string | null;
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: number;
  isOnline?: boolean;
}

export interface ChatMessageUi {
  id: string;
  body: string;
  createdAtLabel: string;
  isMine: boolean;
}

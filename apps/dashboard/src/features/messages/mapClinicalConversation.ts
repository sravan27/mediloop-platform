import { format } from "date-fns";
import type { ClinicalDirectConversation } from "@/types/clinical";
import type { ConversationContextUi, ConversationSummaryUi } from "./types";

export function toBool(v: unknown): boolean {
  if (typeof v === "boolean") return v;
  if (v === "t" || v === "true") return true;
  return false;
}

/** Other participant’s user id for avatar coloring (list, header, about). */
export function counterpartUserIdForViewer(
  c: ClinicalDirectConversation,
  viewerUserId: string | undefined | null,
): string {
  const v = viewerUserId?.trim();
  if (!v) return c.patient_user_id || c.professional_user_id;
  if (v === c.patient_user_id) return c.professional_user_id;
  if (v === c.professional_user_id) return c.patient_user_id;
  return c.patient_user_id || c.professional_user_id;
}

function formatLastMessageAt(iso: string | null | undefined): string {
  if (!iso) return "";
  try {
    return format(new Date(iso), "p");
  } catch {
    return "";
  }
}

/** List rows + base mapping (no pharmacist-only meta). */
export function baseSummaryFromClinical(
  c: ClinicalDirectConversation,
  viewerUserId?: string | null,
): ConversationSummaryUi {
  return {
    id: c.id,
    counterpartUserId: counterpartUserIdForViewer(c, viewerUserId),
    patientName: c.other_party_name || "Unknown",
    patientMeta: null,
    headerSubtitle: null,
    lastMessage: c.last_message_preview || "",
    lastMessageAt: formatLastMessageAt(c.last_message_at),
    unreadCount: toBool(c.unread) ? 1 : 0,
    isOnline: false,
  };
}

export function threadContextFromClinical(
  selected: ClinicalDirectConversation | null,
): ConversationContextUi {
  if (!selected) return "doctor_patient";
  return selected.context === "pharmacist_patient" ? "pharmacist_patient" : "doctor_patient";
}

/** Selected-thread header / chat (includes pharmacy patient display name when applicable). */
export function summaryForSelectedThread(
  selected: ClinicalDirectConversation | null,
  opts: { role: string; pharmacyPatientName: string | null; viewerUserId?: string | null },
): ConversationSummaryUi | null {
  if (!selected) return null;
  const base = baseSummaryFromClinical(selected, opts.viewerUserId);
  if (
    opts.role === "pharmacist" &&
    opts.pharmacyPatientName &&
    selected.context === "pharmacist_patient"
  ) {
    return {
      ...base,
      patientMeta: opts.pharmacyPatientName,
      headerSubtitle: opts.pharmacyPatientName,
    };
  }
  return base;
}

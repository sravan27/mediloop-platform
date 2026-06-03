/**
 * Post pharmacist shortage updates into the clinical direct-message thread.
 */
import { postgresService } from "../../../shared/services/postgresService.ts";
import { notifyRecipientOfClinicalDirectMessage } from "../../clinical/services/clinicalDirectMessageNotify.ts";
import type { PharmacyShortageReason } from "../types/pharmacyShortageNotification.ts";

const REASON_LABELS: Record<PharmacyShortageReason, string> = {
  out_of_stock: "out of stock",
  partial_stock: "partially in stock",
  under_order: "on order from supplier",
  discontinued: "discontinued",
  unavailable: "unavailable",
  generic_available: "generic alternative available",
};

function buildMessageBody(input: {
  reason: PharmacyShortageReason;
  pharmacistMessage: string | null;
}): string {
  const reasonText = REASON_LABELS[input.reason] ?? input.reason;
  const custom = input.pharmacistMessage?.trim();
  const intro =
    `Your pharmacy has an update about one item in your prescription (${reasonText}).`;
  if (custom) {
    return `${intro}\n\n${custom}\n\nPlease open Messages in Mediloop to choose how you would like to proceed.`;
  }
  return `${intro} Please open Messages in Mediloop to review your options.`;
}

export async function postPharmacyShortageDirectMessage(input: {
  pharmacyTenantId: string;
  pharmacistUserId: string;
  patientUserId: string;
  reason: PharmacyShortageReason;
  pharmacistMessage: string | null;
  notificationId: string;
}): Promise<{ conversationId: string; messageId: string } | null> {
  try {
    const body = buildMessageBody({
      reason: input.reason,
      pharmacistMessage: input.pharmacistMessage,
    });
    const preview = body.length > 180 ? `${body.slice(0, 177)}…` : body;

    const conv = await postgresService.query(
      `INSERT INTO public.clinical_conversations (
         tenant_id, context, professional_user_id, patient_user_id
       ) VALUES ($1::uuid, 'pharmacist_patient'::public.clinical_conversation_context, $2::uuid, $3::uuid)
       ON CONFLICT ON CONSTRAINT clinical_conversations_distinct_pair
       DO UPDATE SET updated_at = NOW()
       RETURNING id::text AS id`,
      [input.pharmacyTenantId, input.pharmacistUserId, input.patientUserId],
    );
    const conversationId = String(conv.rows[0]?.id ?? "");
    if (!conversationId) return null;

    const msg = await postgresService.query(
      `INSERT INTO public.clinical_conversation_messages (conversation_id, sender_id, body)
       VALUES ($1::uuid, $2::uuid, $3)
       RETURNING id::text AS id`,
      [conversationId, input.pharmacistUserId, body],
    );
    const messageId = String(msg.rows[0]?.id ?? "");

    await postgresService.query(
      `UPDATE public.clinical_conversations
         SET last_message_at = NOW(),
             last_message_preview = $2,
             updated_at = NOW()
       WHERE id = $1::uuid`,
      [conversationId, preview],
    );

    await notifyRecipientOfClinicalDirectMessage({
      conversationId,
      tenantId: input.pharmacyTenantId,
      senderId: input.pharmacistUserId,
      recipientId: input.patientUserId,
      recipientIsProfessional: false,
      preview,
      conversationContext: "pharmacist_patient",
    });

    return { conversationId, messageId };
  } catch (err) {
    console.warn(
      "[pharmacy-shortage-dm] failed to post clinical message",
      { notificationId: input.notificationId, err },
    );
    return null;
  }
}

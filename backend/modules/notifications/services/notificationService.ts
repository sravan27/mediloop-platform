/**
 * Notification Service
 *
 * High-level service for sending notifications through multiple channels:
 * - Firebase Cloud Messaging (mobile push)
 * - WebSocket (web real-time)
 * - Database (notification history)
 *
 * Uses BullMQ to queue notifications for reliable delivery.
 *
 * Issue #42 — preferences and opt-out
 * -----------------------------------
 *   Every send path now consults `notification_preferences` (table
 *   created by migration 027) BEFORE enqueueing.
 *
 *   - `NotificationPayload.category` is REQUIRED. Handlers and
 *     convenience helpers pass the canonical category they belong to
 *     (`refill`, `recurring_plan`, `order_payment`, ...).
 *   - `sendNotification` and `sendToMultipleUsers` filter the
 *     requested channel set per user; if every channel is dropped
 *     the function returns `{ success: true, skipped: true, ... }`
 *     WITHOUT touching BullMQ.
 *   - `sendToTopic` does NOT gate (the recipient set is unknown at
 *     enqueue time). The payload now carries `category` so the Node
 *     worker can apply per-recipient gating downstream.
 *   - Quiet hours (push only) suppress the `fcm` channel; in-app
 *     channels keep working so the user can catch up later.
 */

import { notificationQueue } from "../queues/notificationQueue.ts";
import {
  type KnownPreferenceCategory,
  notificationPreferenceRepository,
  NotificationPreferenceRepository,
} from "../repositories/notificationPreferenceRepository.ts";
import {
  type EffectiveChannels,
  type InternalChannels,
  resolveEffectiveChannels,
} from "./preferenceResolver.ts";

/** Optional DB row scope for `public.notifications` (migration 027). Worker resolves per user if omitted. */
export interface NotificationDbScope {
  scopeType: "personal_health" | "tenant" | "professional_personal";
  /** UUID when scope is tenant or personal_health */
  scopeTenantId?: string;
  /** UUID; omit for tenant-wide rows visible to all members */
  scopeMembershipId?: string;
  eventType?: string;
}

export interface NotificationPayload {
  /**
   * REQUIRED — canonical category used for preference / opt-out
   * lookups in `public.notification_preferences`. Pass one of the
   * `KnownPreferenceCategory` values or a free-form string for
   * future categories (the DB does not constrain category strings).
   */
  category: KnownPreferenceCategory | string;
  title: string;
  body: string;
  imageUrl?: string;
  data?: Record<string, any>;
  actions?: Array<{
    id: string;
    title: string;
  }>;
  priority?: "high" | "default" | "low";
  sound?: string;
  badge?: number;
  /** Passed to the Node worker for scoped `INSERT` into `public.notifications`. */
  dbScope?: NotificationDbScope;
}

export interface NotificationChannels {
  fcm?: boolean; // Firebase Cloud Messaging (mobile) <-> preference channel `push`
  websocket?: boolean; // WebSocket (web real-time)   <-> preference channel `in_app`
  database?: boolean; // Persist inbox row             <-> preference channel `in_app`
}

const DEFAULT_CHANNELS: NotificationChannels = {
  fcm: true,
  websocket: true,
  database: true,
};

// ---------------------------------------------------------------------------
// Preference repository injection (for tests)
// ---------------------------------------------------------------------------

let preferenceRepo: NotificationPreferenceRepository =
  notificationPreferenceRepository;

/** Test-only hook: swap the preference repository. */
export function setPreferenceRepositoryForTests(
  repo: NotificationPreferenceRepository,
): void {
  preferenceRepo = repo;
}

/** Test-only hook: restore the production singleton. */
export function resetPreferenceRepositoryForTests(): void {
  preferenceRepo = notificationPreferenceRepository;
}

// ---------------------------------------------------------------------------
// Result shapes
// ---------------------------------------------------------------------------

export interface SendSuccessResult {
  success: true;
  jobId?: string | number;
  message: string;
  skipped?: false;
}

export interface SendSkippedResult {
  success: true;
  skipped: true;
  reason: "preferences_all_channels_disabled";
  /** Per-channel reasons (opted_out / quiet_hours). */
  channelsDropped: EffectiveChannels["skipped"];
  message: string;
}

export interface SendErrorResult {
  success: false;
  error: string;
}

export type SendResult = SendSuccessResult | SendSkippedResult | SendErrorResult;

// ---------------------------------------------------------------------------
// sendNotification — single user, gated
// ---------------------------------------------------------------------------

export async function sendNotification(
  userId: string,
  notification: NotificationPayload,
  channels: NotificationChannels = DEFAULT_CHANNELS,
  options: { now?: Date } = {},
): Promise<SendResult> {
  try {
    const prefs = await preferenceRepo.loadForUser(userId);
    const effective = resolveEffectiveChannels(
      prefs,
      notification.category,
      channels,
      options.now ?? new Date(),
    );

    if (effective.allDropped) {
      console.info(
        `🔕 Notification skipped for user ${userId} (category=${notification.category}):`,
        effective.skipped,
      );
      return {
        success: true,
        skipped: true,
        reason: "preferences_all_channels_disabled",
        channelsDropped: effective.skipped,
        message: "All requested channels disabled by user preferences.",
      };
    }

    const job = await notificationQueue.add("send-notification", {
      userId,
      notification,
      channels: effective.channels,
      channelsDropped: effective.skipped,
      category: notification.category,
      createdAt: new Date().toISOString(),
    });

    console.log(`✅ Notification queued for user ${userId}:`, job.id);

    return {
      success: true,
      jobId: job.id,
      message: "Notification queued for delivery",
    };
  } catch (error: any) {
    console.error(`❌ Failed to queue notification for user ${userId}:`, error);
    return {
      success: false,
      error: error.message,
    };
  }
}

// ---------------------------------------------------------------------------
// sendToTopic — broadcast, NOT gated at enqueue
// ---------------------------------------------------------------------------

/**
 * Send notification to topic (broadcast to multiple users).
 *
 * Per-recipient preferences are NOT enforced here because the
 * recipient set is only known to the FCM topic + the Node worker's
 * subscription tables. The Node worker is responsible for filtering
 * each delivery against `notification_preferences` using the
 * `category` we forward in the queue payload.
 */
export async function sendToTopic(
  topic: string,
  notification: NotificationPayload,
  channels: NotificationChannels = { fcm: true, database: true },
): Promise<SendResult> {
  try {
    const job = await notificationQueue.add("send-to-topic", {
      topic,
      notification,
      channels,
      category: notification.category,
      createdAt: new Date().toISOString(),
    });

    console.log(`✅ Topic notification queued for "${topic}":`, job.id);

    return {
      success: true,
      jobId: job.id,
      message: `Notification queued for topic: ${topic}`,
    };
  } catch (error: any) {
    console.error(
      `❌ Failed to queue topic notification for "${topic}":`,
      error,
    );
    return {
      success: false,
      error: error.message,
    };
  }
}

// ---------------------------------------------------------------------------
// sendToMultipleUsers — batch, gated per-recipient
// ---------------------------------------------------------------------------

export interface MultiSendResult {
  success: boolean;
  jobId?: string | number;
  message?: string;
  error?: string;
  /** Users whose every channel was dropped by their preferences. */
  skippedUsers?: string[];
  /** User IDs that survived preference filtering. */
  deliveredUsers?: string[];
}

export async function sendToMultipleUsers(
  userIds: string[],
  notification: NotificationPayload,
  channels: NotificationChannels = DEFAULT_CHANNELS,
  options: { now?: Date } = {},
): Promise<MultiSendResult> {
  try {
    if (userIds.length === 0) {
      return {
        success: true,
        message: "No recipients after filtering",
        skippedUsers: [],
        deliveredUsers: [],
      };
    }

    const prefMap = await preferenceRepo.loadForUsers(userIds);
    const perUserChannels: Record<string, InternalChannels> = {};
    const deliveredUsers: string[] = [];
    const skippedUsers: string[] = [];
    const now = options.now ?? new Date();

    for (const uid of userIds) {
      const prefs = prefMap.get(uid) ?? [];
      const effective = resolveEffectiveChannels(
        prefs,
        notification.category,
        channels,
        now,
      );
      if (effective.allDropped) {
        skippedUsers.push(uid);
      } else {
        deliveredUsers.push(uid);
        perUserChannels[uid] = effective.channels;
      }
    }

    if (deliveredUsers.length === 0) {
      console.info(
        `🔕 Multi-send skipped: every recipient opted out for category=${notification.category}`,
      );
      return {
        success: true,
        message: "All recipients opted out",
        skippedUsers,
        deliveredUsers,
      };
    }

    const job = await notificationQueue.add("send-to-multiple", {
      userIds: deliveredUsers,
      perUserChannels,
      notification,
      channels, // legacy field — workers may fall back to this
      category: notification.category,
      createdAt: new Date().toISOString(),
    });

    console.log(
      `✅ Notification queued for ${deliveredUsers.length}/${userIds.length} users:`,
      job.id,
    );

    return {
      success: true,
      jobId: job.id,
      message: `Notification queued for ${deliveredUsers.length} users (${skippedUsers.length} opted out)`,
      skippedUsers,
      deliveredUsers,
    };
  } catch (error: any) {
    console.error(`❌ Failed to queue notification for multiple users:`, error);
    return {
      success: false,
      error: error.message,
    };
  }
}

// ---------------------------------------------------------------------------
// scheduleNotification — single user, gated
// ---------------------------------------------------------------------------

export async function scheduleNotification(
  userId: string,
  notification: NotificationPayload,
  sendAt: Date,
  channels: NotificationChannels = DEFAULT_CHANNELS,
): Promise<SendResult> {
  try {
    const delay = sendAt.getTime() - Date.now();

    if (delay < 0) {
      throw new Error("Send time must be in the future");
    }

    // Gate against preferences at *schedule* time. This is a snapshot —
    // if the user opts out between schedule and delivery, the job
    // still fires (the worker can re-check at deliver time once
    // issue #42's worker-side gate lands).
    const prefs = await preferenceRepo.loadForUser(userId);
    const effective = resolveEffectiveChannels(
      prefs,
      notification.category,
      channels,
      new Date(),
    );

    if (effective.allDropped) {
      console.info(
        `🔕 Scheduled notification skipped for user ${userId} (category=${notification.category}):`,
        effective.skipped,
      );
      return {
        success: true,
        skipped: true,
        reason: "preferences_all_channels_disabled",
        channelsDropped: effective.skipped,
        message: "All requested channels disabled by user preferences.",
      };
    }

    const job = await notificationQueue.add(
      "send-notification",
      {
        userId,
        notification,
        channels: effective.channels,
        channelsDropped: effective.skipped,
        category: notification.category,
        scheduledFor: sendAt.toISOString(),
        createdAt: new Date().toISOString(),
      },
      { delay },
    );

    console.log(
      `✅ Notification scheduled for user ${userId} at ${sendAt.toISOString()}:`,
      job.id,
    );

    return {
      success: true,
      jobId: job.id,
      message: `Notification scheduled for ${sendAt.toISOString()}`,
    };
  } catch (error: any) {
    console.error(
      `❌ Failed to schedule notification for user ${userId}:`,
      error,
    );
    return {
      success: false,
      error: error.message,
    };
  }
}

// ---------------------------------------------------------------------------
// Convenience helpers (legacy in-product event funnels)
// ---------------------------------------------------------------------------

/**
 * Send appointment reminder (convenience function)
 */
export async function sendAppointmentReminder(
  userId: string,
  appointment: {
    id: string;
    doctorName: string;
    startTime: Date;
    type: "teleconsultation" | "in-person";
  },
) {
  const minutesUntil = Math.floor(
    (appointment.startTime.getTime() - Date.now()) / 1000 / 60,
  );

  return await sendNotification(userId, {
    category: "appointment",
    title: "📅 Appointment Reminder",
    body: `${appointment.type === "teleconsultation" ? "Teleconsultation" : "Appointment"} with ${appointment.doctorName} in ${minutesUntil} minutes`,
    data: {
      type: "appointment_reminder",
      appointmentId: appointment.id,
      screen: "AppointmentDetails",
    },
    actions: [
      {
        id: "join",
        title:
          appointment.type === "teleconsultation" ? "Join Now" : "View Details",
      },
      { id: "reschedule", title: "Reschedule" },
    ],
    priority: "high",
    sound: "reminder.wav",
  });
}

/**
 * Send prescription ready notification (convenience function)
 */
export async function sendPrescriptionReady(
  userId: string,
  prescription: {
    id: string;
    pharmacyName: string;
    pharmacyAddress: string;
  },
) {
  return await sendNotification(userId, {
    category: "prescription",
    title: "💊 Prescription Ready",
    body: `Your prescription is ready for pickup at ${prescription.pharmacyName}`,
    data: {
      type: "prescription_ready",
      prescriptionId: prescription.id,
      screen: "PrescriptionDetails",
    },
    actions: [
      { id: "directions", title: "Get Directions" },
      { id: "call", title: "Call Pharmacy" },
    ],
    priority: "default",
    sound: "default",
  });
}

/**
 * Send new message notification (convenience function)
 */
export async function sendNewMessage(
  userId: string,
  message: {
    id: string;
    senderName: string;
    senderRole: "doctor" | "patient" | "pharmacist";
    preview: string;
    conversationId: string;
  },
) {
  const roleEmoji =
    message.senderRole === "doctor"
      ? "👨‍⚕️"
      : message.senderRole === "pharmacist"
        ? "💊"
        : "👤";

  return await sendNotification(userId, {
    category: "messaging",
    title: `${roleEmoji} ${message.senderName}`,
    body: message.preview,
    data: {
      type: "new_message",
      messageId: message.id,
      conversationId: message.conversationId,
      screen: "Chat",
    },
    priority: "default",
    sound: "message.wav",
  });
}

/**
 * Send system maintenance alert to all users
 */
export async function sendMaintenanceAlert(
  scheduledAt: Date,
  duration: string,
) {
  return await sendToTopic("all_users", {
    category: "system",
    title: "⚠️ System Maintenance",
    body: `Mediloop will be unavailable from ${scheduledAt.toLocaleTimeString()} for ${duration}`,
    data: {
      type: "maintenance",
      scheduledAt: scheduledAt.toISOString(),
    },
    priority: "high",
    sound: "alert.wav",
  });
}

/**
 * Send security alert to healthcare providers
 */
export async function sendSecurityAlert(
  message: string,
  actionRequired?: string,
) {
  return await sendToTopic("all_healthcare_providers", {
    category: "security",
    title: "🔒 Security Alert",
    body: message,
    data: {
      type: "security_alert",
      actionRequired: actionRequired || "none",
    },
    actions: actionRequired
      ? [
          { id: "action", title: actionRequired },
          { id: "dismiss", title: "Dismiss" },
        ]
      : undefined,
    priority: "high",
    sound: "alert.wav",
  });
}

/**
 * Send drug shortage alert to pharmacists
 */
export async function sendDrugShortageAlert(
  drugName: string,
  alternatives?: string[],
) {
  return await sendToTopic("pharmacists_all", {
    category: "pharmacy_alert",
    title: "⚠️ Drug Shortage Alert",
    body: `${drugName} - Limited supply nationwide`,
    data: {
      type: "drug_shortage",
      drugName,
      alternatives: alternatives ? JSON.stringify(alternatives) : undefined,
    },
    priority: "high",
    sound: "alert.wav",
  });
}

/**
 * Alert online doctors in specific clinic about new patient
 */
export async function alertDoctorsNewPatient(
  clinicId: string,
  patient: {
    id: string;
    symptoms: string;
    urgency: "low" | "medium" | "high";
  },
) {
  const urgencyEmoji =
    patient.urgency === "high"
      ? "🚨"
      : patient.urgency === "medium"
        ? "⚠️"
        : "ℹ️";

  return await sendToTopic(`clinic_id_${clinicId}_doctors_online`, {
    category: "clinic_alert",
    title: `${urgencyEmoji} New ${patient.urgency === "high" ? "Urgent " : ""}Patient`,
    body: `Patient waiting: ${patient.symptoms}`,
    data: {
      type: "new_patient_waiting",
      patientId: patient.id,
      clinicId,
      urgency: patient.urgency,
      screen: "AcceptPatient",
    },
    actions: [
      { id: "accept", title: "Accept Patient" },
      { id: "view_details", title: "View Details" },
    ],
    priority: patient.urgency === "high" ? "high" : "default",
    sound: patient.urgency === "high" ? "emergency.wav" : "default",
  });
}

/**
 * Send regulatory update to doctors in specific region
 */
export async function sendRegulatoryUpdate(
  region: string,
  update: {
    title: string;
    summary: string;
    documentUrl: string;
  },
) {
  return await sendToTopic(`doctors_region_${region}`, {
    category: "regulatory",
    title: `📋 ${update.title}`,
    body: update.summary,
    data: {
      type: "regulatory_update",
      region,
      documentUrl: update.documentUrl,
    },
    priority: "default",
    sound: "default",
  });
}

/**
 * Send CME/training opportunity to doctors by specialty
 */
export async function sendTrainingOpportunity(
  specialty: string,
  training: {
    title: string;
    datetime: Date;
    credits: number;
    registrationUrl: string;
  },
) {
  return await sendToTopic(`doctors_specialty_${specialty}`, {
    category: "regulatory",
    title: `📚 ${training.title}`,
    body: `${training.datetime.toLocaleDateString()} - ${training.credits} CME credits`,
    data: {
      type: "training_opportunity",
      specialty,
      datetime: training.datetime.toISOString(),
      registrationUrl: training.registrationUrl,
    },
    actions: [
      { id: "register", title: "Register Now" },
      { id: "remind_later", title: "Remind Me Later" },
    ],
    priority: "default",
    sound: "default",
  });
}

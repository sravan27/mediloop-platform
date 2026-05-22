/**
 * Patient refill reminder preferences (facade over notification_preferences + settings).
 *
 *   GET   /api/patient/reminder-preferences
 *   PATCH /api/patient/reminder-preferences
 */

import { Router, type RouterContext } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import {
  type PatientRefillReminderPreferencesService,
  patientRefillReminderPreferencesService,
} from "../services/patientRefillReminderPreferencesService.ts";
import { notificationsWriteRateLimiter } from "../../../shared/middleware/rateLimitMiddleware.ts";

const router = new Router();

const HH_MM_RE = /^(\d{2}):(\d{2})(?::(\d{2}))?$/;

let routeService: PatientRefillReminderPreferencesService =
  patientRefillReminderPreferencesService;

export function setPatientRefillReminderPreferencesServiceForRoutes(
  service: PatientRefillReminderPreferencesService,
): void {
  routeService = service;
}

export function resetPatientRefillReminderPreferencesServiceForRoutes(): void {
  routeService = patientRefillReminderPreferencesService;
}

function requirePatientUserId(ctx: RouterContext<string>): string | null {
  const user = ctx.state.user as { id?: string; role?: string } | undefined;
  if (!user?.id) {
    ctx.response.status = 401;
    ctx.response.body = { error: "Unauthorized" };
    return null;
  }
  const role = (user.role ?? "").toLowerCase();
  if (role !== "patient") {
    ctx.response.status = 403;
    ctx.response.body = {
      error: "forbidden",
      message: "Only patients can manage refill reminder preferences.",
    };
    return null;
  }
  return user.id;
}

function validateClock(value: unknown): string | null | undefined {
  if (value === null) return null;
  if (value === undefined) return undefined;
  if (typeof value !== "string") return undefined;
  const m = value.match(HH_MM_RE);
  if (!m) return undefined;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  const ss = m[3] != null ? Number(m[3]) : 0;
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59 || ss < 0 || ss > 59) {
    return undefined;
  }
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${
    String(ss).padStart(2, "0")
  }`;
}

async function getPreferences(ctx: RouterContext<string>) {
  const userId = requirePatientUserId(ctx);
  if (!userId) return;
  const prefs = await routeService.getForUser(userId);
  ctx.response.status = 200;
  ctx.response.body = prefs;
}

async function patchPreferences(ctx: RouterContext<string>) {
  const userId = requirePatientUserId(ctx);
  if (!userId) return;

  const body = (await ctx.request.body({ type: "json" }).value.catch(() => null)) as
    | Record<string, unknown>
    | null;
  if (!body || typeof body !== "object") {
    ctx.response.status = 400;
    ctx.response.body = { error: "invalid_body" };
    return;
  }

  const patch: Record<string, unknown> = {};

  if (body.refillRemindersEnabled !== undefined) {
    if (typeof body.refillRemindersEnabled !== "boolean") {
      ctx.response.status = 400;
      ctx.response.body = { error: "invalid_refill_reminders_enabled" };
      return;
    }
    patch.refillRemindersEnabled = body.refillRemindersEnabled;
  }

  if (body.channels !== undefined) {
    if (typeof body.channels !== "object" || body.channels === null) {
      ctx.response.status = 400;
      ctx.response.body = { error: "invalid_channels" };
      return;
    }
    const ch = body.channels as Record<string, unknown>;
    const channels: Record<string, boolean> = {};
    for (const key of ["inApp", "email", "push"] as const) {
      if (ch[key] !== undefined) {
        if (typeof ch[key] !== "boolean") {
          ctx.response.status = 400;
          ctx.response.body = { error: "invalid_channels" };
          return;
        }
        channels[key] = ch[key] as boolean;
      }
    }
    patch.channels = channels;
  }

  const qs = validateClock(body.quietHoursStart);
  if (body.quietHoursStart !== undefined && qs === undefined) {
    ctx.response.status = 400;
    ctx.response.body = { error: "invalid_quiet_hours" };
    return;
  }
  if (qs !== undefined) patch.quietHoursStart = qs;

  const qe = validateClock(body.quietHoursEnd);
  if (body.quietHoursEnd !== undefined && qe === undefined) {
    ctx.response.status = 400;
    ctx.response.body = { error: "invalid_quiet_hours" };
    return;
  }
  if (qe !== undefined) patch.quietHoursEnd = qe;

  if (body.timezone !== undefined) {
    if (body.timezone !== null && typeof body.timezone !== "string") {
      ctx.response.status = 400;
      ctx.response.body = { error: "invalid_timezone" };
      return;
    }
    patch.timezone = body.timezone;
  }

  if (body.reminderLeadDays !== undefined) {
    const n = Number(body.reminderLeadDays);
    if (!Number.isInteger(n) || n < 0 || n > 60) {
      ctx.response.status = 400;
      ctx.response.body = { error: "invalid_reminder_lead_days" };
      return;
    }
    patch.reminderLeadDays = n;
  }

  if (body.allowManualReviewReminders !== undefined) {
    if (typeof body.allowManualReviewReminders !== "boolean") {
      ctx.response.status = 400;
      ctx.response.body = { error: "invalid_allow_manual_review_reminders" };
      return;
    }
    patch.allowManualReviewReminders = body.allowManualReviewReminders;
  }

  const updated = await routeService.patchForUser(userId, patch);
  ctx.response.status = 200;
  ctx.response.body = updated;
}

router.get("/api/patient/reminder-preferences", getPreferences);
router.patch(
  "/api/patient/reminder-preferences",
  notificationsWriteRateLimiter,
  patchPreferences,
);

export const patientReminderPreferencesRoutes = router;
export {
  getPreferences as getPatientReminderPreferencesHandler,
  patchPreferences as patchPatientReminderPreferencesHandler,
};

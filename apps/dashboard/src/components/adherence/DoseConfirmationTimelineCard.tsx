/**
 * Frontend / Backend PR 9 — read-only timeline of patient-reported
 * dose confirmations.
 *
 * Rendered on `/adherence/:planId` for:
 *   - the patient who owns the plan (sees their own log)
 *   - the prescriber-of-record (doctor / vet / superadmin) — read only
 *
 * Pharmacist / delivery roles never reach this surface (the parent
 * page is patient + prescriber gated). Even so, this component
 * collapses to `null` for unsupported roles as a belt-and-braces
 * guard against future routing regressions.
 *
 * Hard rules baked into this surface:
 *
 *   - No edit / delete / re-classify controls anywhere. Even the
 *     prescriber view is strictly observational.
 *   - Score disclaimer is always rendered ("Dose confirmations are
 *     not included in the adherence score yet.") so the score
 *     contract stays visible from both audiences.
 *   - Wording is supportive and observational; never accusatory
 *     (the accusation-guard test scans this DOM for BANNED_TERMS).
 *   - The note may include free text. We render it verbatim (the
 *     server truncates at 280 chars). No medical conclusions are
 *     drawn from it on this surface — the prescriber sees it for
 *     context only.
 */

import * as React from "react";
import { format } from "date-fns";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { EmptyState } from "@/components/prescriptions/EmptyState";
import {
  DOSE_CONFIRMATION_ACTION_COPY,
  DOSE_CONFIRMATION_HEADING_COPY,
  type DoseConfirmationAction,
} from "@/lib/adherence/adherenceCopy";
import type { ApiDoseConfirmation } from "@/services/adherenceApi";

function fmtWhen(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "PP p");
  } catch {
    return iso;
  }
}

function actionCopy(
  raw: ApiDoseConfirmation["action"],
): { label: string; hint?: string } {
  // `no_response` is the Phase-C cron's "I never heard back from
  // the patient" outcome. It can show up on the timeline once the
  // future cron lands; render a neutral, observational label.
  if (raw === "no_response") {
    return {
      label: "No reply to the reminder",
      hint:
        "The reminder went out but no response was logged before it expired.",
    };
  }
  const copy = DOSE_CONFIRMATION_ACTION_COPY[raw as DoseConfirmationAction];
  return { label: copy.label, hint: copy.hint };
}

export interface DoseConfirmationTimelineCardProps {
  /** Viewer's role from `useAuth().userRole`. */
  role: string | undefined;
  /** Newest-first list from `listDoseConfirmations(planId)`. */
  entries: ApiDoseConfirmation[];
}

const ALLOWED_VIEWER_ROLES = new Set([
  "patient",
  "doctor",
  "veterinarian",
  "superadmin",
]);

export function DoseConfirmationTimelineCard(
  props: DoseConfirmationTimelineCardProps,
) {
  const { role, entries } = props;
  const lower = (role ?? "").toLowerCase();
  if (!ALLOWED_VIEWER_ROLES.has(lower)) return null;

  const isPatient = lower === "patient";
  const title = isPatient
    ? "Your dose log"
    : DOSE_CONFIRMATION_HEADING_COPY.prescriberTimelineTitle;
  const desc = isPatient
    ? DOSE_CONFIRMATION_HEADING_COPY.body
    : DOSE_CONFIRMATION_HEADING_COPY.prescriberTimelineHint;
  const emptyDescription = isPatient
    ? DOSE_CONFIRMATION_HEADING_COPY.emptyPatient
    : DOSE_CONFIRMATION_HEADING_COPY.emptyPrescriber;

  return (
    <Card data-testid="dose-confirmation-timeline">
      <CardHeader>
        <CardTitle className="text-lg">{title}</CardTitle>
        <CardDescription>{desc}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <p
          className="text-xs text-muted-foreground"
          data-testid="dose-timeline-score-disclaimer"
        >
          {DOSE_CONFIRMATION_HEADING_COPY.scoreDisclaimer}
        </p>

        {entries.length === 0
          ? (
            <EmptyState
              title="Nothing logged yet"
              description={emptyDescription}
            />
          )
          : (
            <ol className="space-y-2" data-testid="dose-timeline-list">
              {entries.map((e) => {
                const c = actionCopy(e.action);
                return (
                  <li
                    key={e.id}
                    data-dose-id={e.id}
                    data-action={e.action}
                    className="rounded-md border border-muted-foreground/15 px-3 py-2 text-sm"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex flex-col">
                        <span className="font-medium">{c.label}</span>
                        <span className="text-xs text-muted-foreground">
                          {fmtWhen(e.confirmedAt ?? e.createdAt)}
                        </span>
                      </div>
                    </div>
                    {e.note
                      ? (
                        <p
                          className="mt-1 text-xs text-muted-foreground"
                          data-testid={`dose-note-${e.id}`}
                        >
                          {e.note}
                        </p>
                      )
                      : null}
                  </li>
                );
              })}
            </ol>
          )}
      </CardContent>
    </Card>
  );
}

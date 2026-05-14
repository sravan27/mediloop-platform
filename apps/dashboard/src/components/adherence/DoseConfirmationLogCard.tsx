/**
 * Frontend / Backend PR 9 — patient-side dose confirmation log card.
 *
 * Rendered on `/adherence/:planId` for patients only. Lets the
 * patient log a single dose event (taken / skipped / snoozed /
 * side_effect / paused_by_doctor / ran_out / other) plus an
 * optional short note.
 *
 * Hard rules baked into this surface:
 *
 *   - Patient-only. The parent page collapses this to null for
 *     non-patients, and we double-belt the role check here so the
 *     CTA can never appear by accident.
 *   - Supportive, observational wording (`DOSE_CONFIRMATION_*` from
 *     `adherenceCopy.ts`). Never accusatory. The accusation-guard
 *     test scans this DOM for BANNED_TERMS.
 *   - Mandatory disclaimer "Dose confirmations are not included in
 *     the adherence score yet." sits inside the card AND inside the
 *     dialog so the user always sees it before submitting.
 *   - No clinical decisions are made client-side: we just write the
 *     row and refresh the parent.
 *   - Note is OPTIONAL and trimmed; an explicitly-empty string is
 *     sent as `null` so the server's `invalid_note` guard isn't
 *     hit on whitespace-only input.
 */

import * as React from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";

import {
  DOSE_CONFIRMATION_ACTION_COPY,
  DOSE_CONFIRMATION_HEADING_COPY,
  type DoseConfirmationAction,
} from "@/lib/adherence/adherenceCopy";
import {
  fieldErrorsFromApiError,
  pageErrorMessage,
} from "@/lib/prescriptions/prescriptionErrorMessages";
import {
  createDoseConfirmation,
  type ApiDoseConfirmation,
} from "@/services/adherenceApi";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";

const NOTE_MAX_LENGTH = 280;

const ACTION_ORDER: readonly DoseConfirmationAction[] = [
  "taken",
  "skipped",
  "snoozed",
  "side_effect",
  "ran_out",
  "paused_by_doctor",
  "other",
];

export interface DoseConfirmationLogCardProps {
  planId: string;
  /** Viewer's role from `useAuth().userRole`. The card is patient-only;
   *  any other role collapses to `null`. */
  role: string | undefined;
  /** Fires after a successful log so the parent can refresh the
   *  timeline query. The patient list query key should be the same
   *  one the prescriber view uses (single source of truth). */
  onLogged?: (row: ApiDoseConfirmation) => void;
}

export function DoseConfirmationLogCard(props: DoseConfirmationLogCardProps) {
  const { planId, role, onLogged } = props;
  const lowerRole = (role ?? "").toLowerCase();
  if (lowerRole !== "patient") return null;

  const [open, setOpen] = React.useState(false);
  const [action, setAction] = React.useState<DoseConfirmationAction | "">("");
  const [note, setNote] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [pageError, setPageError] = React.useState<string | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [noteError, setNoteError] = React.useState<string | null>(null);

  function resetState() {
    setAction("");
    setNote("");
    setSubmitting(false);
    setPageError(null);
    setActionError(null);
    setNoteError(null);
  }

  function openDialog() {
    resetState();
    setOpen(true);
  }

  function closeDialog() {
    if (submitting) return;
    setOpen(false);
    resetState();
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPageError(null);
    setActionError(null);
    setNoteError(null);
    if (!action) {
      setActionError("Please pick how this dose went before saving.");
      return;
    }
    const trimmedNote = note.trim();
    if (trimmedNote.length > NOTE_MAX_LENGTH) {
      setNoteError(
        `Please keep your note under ${NOTE_MAX_LENGTH} characters.`,
      );
      return;
    }
    setSubmitting(true);
    try {
      const row = await createDoseConfirmation({
        recurringPlanId: planId,
        action,
        note: trimmedNote.length === 0 ? null : trimmedNote,
      });
      toast.success(DOSE_CONFIRMATION_HEADING_COPY.successToast);
      setOpen(false);
      resetState();
      onLogged?.(row);
    } catch (err) {
      if (err instanceof PrescriptionsApiError) {
        const fields = fieldErrorsFromApiError(err);
        if (fields.doseAction) setActionError(fields.doseAction);
        if (fields.doseNote) setNoteError(fields.doseNote);
        if (!fields.doseAction && !fields.doseNote) {
          setPageError(pageErrorMessage(err));
        }
      } else {
        setPageError("Couldn't save this log. Please try again in a moment.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  const selectedHint = action
    ? DOSE_CONFIRMATION_ACTION_COPY[action].hint
    : null;

  return (
    <Card data-testid="dose-confirmation-log-card">
      <CardHeader>
        <CardTitle className="text-lg">
          {DOSE_CONFIRMATION_HEADING_COPY.title}
        </CardTitle>
        <CardDescription>
          {DOSE_CONFIRMATION_HEADING_COPY.body}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <p
          className="text-xs text-muted-foreground"
          data-testid="dose-score-disclaimer"
        >
          {DOSE_CONFIRMATION_HEADING_COPY.scoreDisclaimer}
        </p>
        <Button
          type="button"
          onClick={openDialog}
          data-testid="dose-log-open"
        >
          Log a dose
        </Button>
      </CardContent>

      <Dialog
        open={open}
        onOpenChange={(o) => {
          if (!o) closeDialog();
        }}
      >
        <DialogContent data-testid="dose-log-dialog">
          <DialogHeader>
            <DialogTitle>
              {DOSE_CONFIRMATION_HEADING_COPY.title}
            </DialogTitle>
            <DialogDescription>
              {DOSE_CONFIRMATION_HEADING_COPY.body}
            </DialogDescription>
          </DialogHeader>

          <form
            noValidate
            className="space-y-4"
            onSubmit={handleSubmit}
            data-testid="dose-log-form"
          >
            <p
              className="text-xs text-muted-foreground"
              data-testid="dose-score-disclaimer-dialog"
            >
              {DOSE_CONFIRMATION_HEADING_COPY.scoreDisclaimer}
            </p>

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">
                How did this dose go?
              </legend>
              <RadioGroup
                value={action || undefined}
                onValueChange={(v) =>
                  setAction(v as DoseConfirmationAction)}
                aria-label="Dose outcome"
                data-testid="dose-action-group"
              >
                {ACTION_ORDER.map((a) => {
                  const copy = DOSE_CONFIRMATION_ACTION_COPY[a];
                  return (
                    <div key={a} className="flex items-start gap-2">
                      <RadioGroupItem
                        id={`dose-action-${a}`}
                        value={a}
                        data-testid={`dose-action-${a}`}
                      />
                      <Label
                        htmlFor={`dose-action-${a}`}
                        className="flex-1 cursor-pointer"
                      >
                        <span className="font-medium">{copy.label}</span>
                        <span className="block text-xs text-muted-foreground">
                          {copy.hint}
                        </span>
                      </Label>
                    </div>
                  );
                })}
              </RadioGroup>
              {actionError
                ? (
                  <p
                    className="text-sm text-destructive"
                    data-testid="dose-action-error"
                    role="alert"
                  >
                    {actionError}
                  </p>
                )
                : null}
              {selectedHint
                ? (
                  <p
                    className="text-xs text-muted-foreground"
                    data-testid="dose-action-selected-hint"
                  >
                    {selectedHint}
                  </p>
                )
                : null}
            </fieldset>

            <div className="space-y-1">
              <Label htmlFor="dose-note">Note (optional)</Label>
              <Textarea
                id="dose-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={3}
                maxLength={NOTE_MAX_LENGTH}
                placeholder="A short, optional reason — e.g. felt drowsy, decided to wait an hour."
                data-testid="dose-note"
                aria-invalid={noteError ? true : undefined}
              />
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">
                  Up to {NOTE_MAX_LENGTH} characters. Your prescriber may see
                  this note.
                </span>
                <span
                  className="text-xs text-muted-foreground"
                  data-testid="dose-note-counter"
                >
                  {note.length}/{NOTE_MAX_LENGTH}
                </span>
              </div>
              {noteError
                ? (
                  <p
                    className="text-sm text-destructive"
                    data-testid="dose-note-error"
                    role="alert"
                  >
                    {noteError}
                  </p>
                )
                : null}
            </div>

            {pageError
              ? (
                <p
                  className="text-sm text-destructive"
                  data-testid="dose-log-error"
                  role="alert"
                >
                  {pageError}
                </p>
              )
              : null}

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={closeDialog}
                disabled={submitting}
                data-testid="dose-log-cancel"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submitting}
                data-testid="dose-log-submit"
              >
                {submitting ? "Saving…" : "Save dose log"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

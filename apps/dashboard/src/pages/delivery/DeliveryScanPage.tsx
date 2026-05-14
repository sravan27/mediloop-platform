/**
 * Frontend PR 7 — driver-facing delivery scan page.
 *
 *   /delivery/scan
 *
 * Auth model
 * ----------------------------------------------------------------------
 * The delivery provider authenticates with the
 * `x-delivery-provider-key` HTTP header (Phase 2 PR 8 choice A2).
 * Drivers are NOT Mediloop users, so this page sits outside the
 * authenticated dashboard shell and asks the driver to paste their
 * provider key once per session. The key is held in component
 * state and never written to `localStorage` / `sessionStorage`.
 *
 * Privacy contract (HARD)
 * ----------------------------------------------------------------------
 *   - We display only the minimal scan response: package
 *     reference, delivery status, recipient type / name,
 *     transitioned-at timestamp. Medication / prescription /
 *     patient address / order amount fields are never requested
 *     here and would be rejected by the page-level no-leakage
 *     test anyway.
 *   - The raw QR token entered by the driver lives in component
 *     state and is dropped after every successful submit so the
 *     UI stops echoing it back.
 *   - We never log token / key to console.
 */

import * as React from "react";
import { format } from "date-fns";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import {
  postDeliveryScan,
  type ApiDeliveryScanSuccess,
  type DeliveryScanFailureReason,
  type DeliveryScanIntent,
} from "@/services/packagingApi";
import { PrescriptionsApiError } from "@/services/prescriptionsApi";
import { pageErrorMessage } from "@/lib/prescriptions/prescriptionErrorMessages";

const FAILURE_REASONS: { value: DeliveryScanFailureReason; label: string }[] = [
  { value: "recipient_absent", label: "Recipient absent" },
  { value: "recipient_refused", label: "Recipient refused" },
  { value: "wrong_address", label: "Wrong address" },
  { value: "damaged", label: "Package damaged" },
  { value: "expired_token", label: "QR token expired" },
  { value: "other", label: "Other" },
];

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return format(new Date(iso), "PP p");
  } catch {
    return iso;
  }
}

interface ScanFormState {
  providerKey: string;
  token: string;
  intent: DeliveryScanIntent;
  recipientType: "patient" | "trusted_person";
  recipientName: string;
  failureReason: DeliveryScanFailureReason | "";
  driverExternalId: string;
}

const INITIAL_STATE: ScanFormState = {
  providerKey: "",
  token: "",
  intent: "deliver",
  recipientType: "patient",
  recipientName: "",
  failureReason: "",
  driverExternalId: "",
};

function DeliveryScanPageInner() {
  const [form, setForm] = React.useState<ScanFormState>(INITIAL_STATE);
  const [submitting, setSubmitting] = React.useState(false);
  const [pageError, setPageError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<ApiDeliveryScanSuccess | null>(
    null,
  );

  function patch<K extends keyof ScanFormState>(
    key: K,
    value: ScanFormState[K],
  ) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPageError(null);
    setResult(null);

    if (form.providerKey.trim().length === 0) {
      setPageError("Please enter your delivery-provider key.");
      return;
    }
    if (form.token.trim().length === 0) {
      setPageError("Please scan or paste the QR token before submitting.");
      return;
    }
    if (form.intent === "fail" && form.failureReason === "") {
      setPageError(
        "Please pick a failure reason when reporting a failed delivery.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const scan = await postDeliveryScan(form.providerKey.trim(), {
        token: form.token.trim(),
        intent: form.intent,
        recipientType: form.intent === "deliver"
          ? form.recipientType
          : undefined,
        recipientName: form.intent === "deliver" &&
            form.recipientName.trim().length > 0
          ? form.recipientName.trim()
          : null,
        failureReason: form.intent === "fail"
          ? (form.failureReason as DeliveryScanFailureReason)
          : null,
        driverExternalId: form.driverExternalId.trim().length > 0
          ? form.driverExternalId.trim()
          : null,
      });
      setResult(scan);
      // Drop the token & recipient bits so the next scan starts clean.
      // We deliberately KEEP `providerKey` so the driver doesn't
      // have to re-paste it per scan, but it never goes to storage.
      setForm((prev) => ({
        ...prev,
        token: "",
        recipientName: "",
        failureReason: "",
      }));
    } catch (err) {
      if (err instanceof PrescriptionsApiError) {
        setPageError(
          pageErrorMessage(err) ?? "Scan could not be processed.",
        );
      } else {
        setPageError("Scan could not be processed.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-muted/30 px-4 py-8">
      <div className="mx-auto max-w-xl space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">Mediloop delivery scan</CardTitle>
            <p className="text-sm text-muted-foreground">
              Record a pickup, delivery, or failed attempt. Mediloop
              does not provide routing or recipient details — please
              keep using your dispatch system for that.
            </p>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-4"
              onSubmit={(e) => void handleSubmit(e)}
              noValidate
              data-testid="delivery-scan-form"
            >
              <div className="space-y-1">
                <Label htmlFor="provider-key">Delivery-provider key</Label>
                <Input
                  id="provider-key"
                  type="password"
                  autoComplete="off"
                  value={form.providerKey}
                  onChange={(e) => patch("providerKey", e.target.value)}
                  placeholder="supplied by your dispatch admin"
                  data-testid="provider-key"
                />
                <p className="text-xs text-muted-foreground">
                  Kept in this browser tab only — not saved.
                </p>
              </div>

              <div className="space-y-1">
                <Label htmlFor="qr-token">QR token</Label>
                <Input
                  id="qr-token"
                  autoComplete="off"
                  value={form.token}
                  onChange={(e) => patch("token", e.target.value)}
                  placeholder="paste the token from the package QR"
                  data-testid="qr-token"
                />
                <p className="text-xs text-muted-foreground">
                  Cleared after each successful scan.
                </p>
              </div>

              <div className="space-y-1">
                <Label>Scan action</Label>
                <RadioGroup
                  value={form.intent}
                  onValueChange={(v) =>
                    patch("intent", v as DeliveryScanIntent)}
                  className="grid grid-cols-3 gap-2"
                >
                  <label className="flex cursor-pointer items-center gap-2 rounded-md border p-2 text-sm">
                    <RadioGroupItem value="pickup" data-testid="intent-pickup" />
                    Pickup
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 rounded-md border p-2 text-sm">
                    <RadioGroupItem value="deliver" data-testid="intent-deliver" />
                    Deliver
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 rounded-md border p-2 text-sm">
                    <RadioGroupItem value="fail" data-testid="intent-fail" />
                    Fail
                  </label>
                </RadioGroup>
              </div>

              {form.intent === "deliver"
                ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="recipient-type">Recipient type</Label>
                      <Select
                        value={form.recipientType}
                        onValueChange={(v) =>
                          patch(
                            "recipientType",
                            v as "patient" | "trusted_person",
                          )}
                      >
                        <SelectTrigger
                          id="recipient-type"
                          data-testid="recipient-type"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="patient">Patient</SelectItem>
                          <SelectItem value="trusted_person">
                            Trusted person
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="recipient-name">
                        Recipient name (optional)
                      </Label>
                      <Input
                        id="recipient-name"
                        value={form.recipientName}
                        onChange={(e) =>
                          patch("recipientName", e.target.value)}
                        placeholder="who actually received the parcel"
                        data-testid="recipient-name"
                      />
                    </div>
                  </div>
                )
                : null}

              {form.intent === "fail"
                ? (
                  <div className="space-y-1">
                    <Label htmlFor="failure-reason">Failure reason</Label>
                    <Select
                      value={form.failureReason}
                      onValueChange={(v) =>
                        patch(
                          "failureReason",
                          v as DeliveryScanFailureReason,
                        )}
                    >
                      <SelectTrigger
                        id="failure-reason"
                        data-testid="failure-reason"
                      >
                        <SelectValue placeholder="pick a reason" />
                      </SelectTrigger>
                      <SelectContent>
                        {FAILURE_REASONS.map((r) => (
                          <SelectItem key={r.value} value={r.value}>
                            {r.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )
                : null}

              <div className="space-y-1">
                <Label htmlFor="driver-external-id">
                  Driver id (optional)
                </Label>
                <Input
                  id="driver-external-id"
                  value={form.driverExternalId}
                  onChange={(e) => patch("driverExternalId", e.target.value)}
                  placeholder="your dispatch-system driver id"
                  data-testid="driver-external-id"
                />
              </div>

              {pageError
                ? (
                  <div
                    role="alert"
                    className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
                    data-testid="scan-error"
                  >
                    {pageError}
                  </div>
                )
                : null}

              <div className="flex justify-end">
                <Button
                  type="submit"
                  disabled={submitting}
                  data-testid="scan-submit"
                >
                  {submitting ? "Submitting…" : "Submit scan"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {result
          ? (
            <Card data-testid="scan-result">
              <CardHeader>
                <CardTitle className="text-lg">Scan recorded</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                      Package reference
                    </dt>
                    <dd
                      className="font-mono text-sm"
                      data-testid="result-package-reference"
                    >
                      {result.packageReference}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                      Delivery status
                    </dt>
                    <dd
                      className="text-sm capitalize"
                      data-testid="result-status"
                    >
                      {result.deliveryStatus.replace(/_/g, " ")}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                      Recipient type
                    </dt>
                    <dd
                      className="text-sm capitalize"
                      data-testid="result-recipient-type"
                    >
                      {result.recipientType.replace(/_/g, " ")}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                      Recipient name
                    </dt>
                    <dd
                      className="text-sm"
                      data-testid="result-recipient-name"
                    >
                      {result.recipientName ?? "—"}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                      Transitioned at
                    </dt>
                    <dd
                      className="text-sm"
                      data-testid="result-transitioned-at"
                    >
                      {formatDate(result.transitionedAt)}
                    </dd>
                  </div>
                </dl>
              </CardContent>
            </Card>
          )
          : null}
      </div>
    </div>
  );
}

const DeliveryScanPage = () => <DeliveryScanPageInner />;

export default DeliveryScanPage;

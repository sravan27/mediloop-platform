/**
 * Frontend PR 5 — patient-facing modal for sending a signed
 * prescription to a pharmacy.
 *
 * UX shape
 * ----------------------------------------------------------------------
 * Two radio choices: "Send to my default pharmacy" (preferred when the
 * patient has one on file) and "Send to a different pharmacy this time"
 * (opens a search field backed by GET /api/pharmacies?search=). When
 * the patient picks the second option we deliberately keep the
 * pharmacy id local to this routing — we never call any user-prefs
 * mutation route, so the patient's stored default pharmacy stays put.
 *
 * Default-pharmacy display
 * ----------------------------------------------------------------------
 * The host (PrescriptionActionsPanel) calls `getMyPreferredPharmacy()`
 * and passes the result in via `defaultPharmacy`. We render its
 * `displayName` so the patient sees the real pharmacy name rather
 * than generic copy.
 *
 * Privacy contract
 * ----------------------------------------------------------------------
 * - No medication name, prescription detail, or address is rendered.
 * - No QR code (delivery or otherwise) is rendered.
 * - The directory exposes only `tenantId` + `displayName` per entry.
 */

import * as React from "react";
import { useQuery } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

import {
  listPharmacies,
  type ApiPharmacyDirectoryEntry,
} from "@/services/prescriptionsApi";

export type RouteSelection =
  | { kind: "default" }
  | { kind: "override"; pharmacyTenantId: string };

export interface RouteToPharmacyModalProps {
  open: boolean;
  submitting?: boolean;
  /** Patient's default pharmacy, if any. `null` => no default on file. */
  defaultPharmacy: ApiPharmacyDirectoryEntry | null | undefined;
  /** Already-mapped page-level error string (or null). */
  errorMessage?: string | null;
  /** Already-mapped field-level error for the pharmacyTenantId field. */
  fieldErrorMessage?: string | null;
  onClose: () => void;
  onConfirm: (selection: RouteSelection) => Promise<void> | void;
}

function useDirectory(open: boolean, search: string) {
  return useQuery({
    queryKey: ["pharmacies", "directory", search.trim()],
    queryFn: () => listPharmacies({ search: search.trim(), limit: 25 }),
    enabled: open,
    staleTime: 30_000,
  });
}

export function RouteToPharmacyModal(props: RouteToPharmacyModalProps) {
  const {
    open,
    submitting,
    defaultPharmacy,
    errorMessage,
    fieldErrorMessage,
    onClose,
    onConfirm,
  } = props;

  // We default to "default" mode and flip to "override" as soon as
  // the parent confirms that no default-pharmacy exists. We need this
  // two-step shape because the host (`PrescriptionActionsPanel`)
  // resolves `defaultPharmacy` via `useQuery` and the modal can mount
  // before that query has settled.
  const [mode, setMode] = React.useState<"default" | "override">(
    defaultPharmacy ? "default" : "override",
  );
  const [userPicked, setUserPicked] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [selectedPharmacyId, setSelectedPharmacyId] = React.useState<
    string | null
  >(null);
  const [localError, setLocalError] = React.useState<string | null>(null);

  // Re-derive the default mode whenever the patient's default pharmacy
  // resolves — but only while the patient hasn't manually picked a
  // different mode in this open session.
  React.useEffect(() => {
    if (!userPicked) {
      setMode(defaultPharmacy ? "default" : "override");
    }
  }, [defaultPharmacy, userPicked]);

  React.useEffect(() => {
    if (!open) {
      setUserPicked(false);
      setSearch("");
      setSelectedPharmacyId(null);
      setLocalError(null);
      setMode(defaultPharmacy ? "default" : "override");
    }
  }, [open, defaultPharmacy]);

  function handleModeChange(v: "default" | "override") {
    setUserPicked(true);
    setMode(v);
    setLocalError(null);
  }

  const directory = useDirectory(open && mode === "override", search);

  async function handleConfirm() {
    setLocalError(null);
    if (mode === "default") {
      if (!defaultPharmacy) {
        setLocalError(
          "You haven't set a default pharmacy yet. Please pick one below.",
        );
        return;
      }
      await onConfirm({ kind: "default" });
      return;
    }
    if (!selectedPharmacyId) {
      setLocalError("Please pick a pharmacy from the list below.");
      return;
    }
    await onConfirm({
      kind: "override",
      pharmacyTenantId: selectedPharmacyId,
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent
        className="max-w-lg"
        data-testid="route-to-pharmacy-modal"
      >
        <DialogHeader>
          <DialogTitle>Send to a pharmacy</DialogTitle>
          <DialogDescription>
            Your prescription stays in your account — sending it just lets a
            pharmacy start preparing it.
          </DialogDescription>
        </DialogHeader>

        <RadioGroup
          value={mode}
          onValueChange={(v) => handleModeChange(v as "default" | "override")}
          className="space-y-3"
          data-testid="route-mode-group"
        >
          <div className="flex items-start gap-3 rounded-md border p-3">
            <RadioGroupItem
              id="route-mode-default"
              value="default"
              disabled={!defaultPharmacy}
              data-testid="route-mode-default"
            />
            <div className="flex-1 space-y-1">
              <Label htmlFor="route-mode-default" className="cursor-pointer">
                Send to my default pharmacy
              </Label>
              <p className="text-sm text-muted-foreground">
                {defaultPharmacy
                  ? (
                    <>
                      Your default on file is{" "}
                      <span
                        className="font-medium text-foreground"
                        data-testid="default-pharmacy-name"
                      >
                        {defaultPharmacy.displayName}
                      </span>
                      .
                    </>
                  )
                  : "You haven't set a default pharmacy yet."}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-md border p-3">
            <RadioGroupItem
              id="route-mode-override"
              value="override"
              data-testid="route-mode-override"
            />
            <div className="flex-1 space-y-2">
              <Label htmlFor="route-mode-override" className="cursor-pointer">
                Send to a different pharmacy this time
              </Label>
              <p className="text-sm text-muted-foreground">
                This only changes where this prescription goes — your default
                pharmacy stays the same.
              </p>
              {mode === "override"
                ? (
                  <div className="space-y-2 pt-1">
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search pharmacies by name…"
                      data-testid="route-pharmacy-search"
                    />
                    <div
                      className="max-h-44 overflow-y-auto rounded-md border bg-background"
                      data-testid="route-pharmacy-list"
                    >
                      {directory.isLoading
                        ? (
                          <p className="px-3 py-2 text-sm text-muted-foreground">
                            Loading pharmacies…
                          </p>
                        )
                        : directory.isError
                        ? (
                          <p
                            className="px-3 py-2 text-sm text-destructive"
                            data-testid="route-pharmacy-error"
                          >
                            Could not load pharmacies. Please try again.
                          </p>
                        )
                        : (directory.data?.items.length ?? 0) === 0
                        ? (
                          <p className="px-3 py-2 text-sm text-muted-foreground">
                            No pharmacies matched.
                          </p>
                        )
                        : (
                          <ul>
                            {directory.data!.items.map((p) => {
                              const active = selectedPharmacyId === p.tenantId;
                              return (
                                <li key={p.tenantId}>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSelectedPharmacyId(p.tenantId)}
                                    aria-pressed={active}
                                    data-pharmacy-id={p.tenantId}
                                    className={`w-full px-3 py-2 text-left text-sm hover:bg-muted ${
                                      active
                                        ? "bg-muted font-medium"
                                        : "text-foreground"
                                    }`}
                                  >
                                    {p.displayName}
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                    </div>
                  </div>
                )
                : null}
            </div>
          </div>
        </RadioGroup>

        {(localError ?? fieldErrorMessage)
          ? (
            <p
              className="text-sm text-destructive"
              data-error-field="pharmacyTenantId"
            >
              {localError ?? fieldErrorMessage}
            </p>
          )
          : null}

        {errorMessage
          ? (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
              data-testid="route-modal-page-error"
            >
              {errorMessage}
            </div>
          )
          : null}

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={submitting}
            data-testid="route-confirm"
          >
            {submitting ? "Sending…" : "Send to pharmacy"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

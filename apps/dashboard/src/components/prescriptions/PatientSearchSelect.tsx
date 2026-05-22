/**
 * Prescriber patient picker for prescription draft creation.
 * Never surfaces raw UUID as the primary label.
 */

import * as React from "react";
import { Loader2, Search, X } from "lucide-react";
import { useDebouncedCallback } from "use-debounce";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { avatarToneClassForUserId } from "@/lib/avatarTone";
import { initialsFromDisplayName } from "@/features/messages/initials";
import { cn } from "@/lib/utils";
import {
  searchDoctorPatientsApi,
  type DoctorPatientLookupRow,
} from "@/services/doctorPatientsApi";

export interface PatientSearchSelectProps {
  value: string;
  selectedPatient: DoctorPatientLookupRow | null;
  onPatientIdChange: (patientId: string) => void;
  onSelectedPatientChange: (patient: DoctorPatientLookupRow | null) => void;
  disabled?: boolean;
  errorMessage?: string;
}

function formatPatientSubtitle(patient: DoctorPatientLookupRow): string {
  const parts: string[] = [];
  if (patient.dateOfBirth) {
    parts.push(`DOB ${patient.dateOfBirth}`);
  } else if (patient.ageYears != null) {
    parts.push(`Age ${patient.ageYears}`);
  }
  if (patient.patientReference) {
    parts.push(`Ref ${patient.patientReference}`);
  }
  if (patient.email) {
    parts.push(patient.email);
  }
  return parts.join(" · ");
}

function patientMatchesQuery(
  patient: DoctorPatientLookupRow,
  q: string,
): boolean {
  const needle = q.toLowerCase();
  return (
    patient.fullName.toLowerCase().includes(needle) ||
    (patient.email?.toLowerCase().includes(needle) ?? false) ||
    (patient.patientReference?.toLowerCase().includes(needle) ?? false)
  );
}

export function PatientInitialsAvatar({
  patient,
  size = "md",
  className,
}: {
  patient: Pick<DoctorPatientLookupRow, "id" | "fullName">;
  size?: "sm" | "md";
  className?: string;
}) {
  const dim = size === "sm" ? "h-8 w-8 text-xs" : "h-9 w-9 text-sm";
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full font-medium",
        dim,
        avatarToneClassForUserId(patient.id),
        className,
      )}
      data-testid="patient-initials-avatar"
      aria-hidden
    >
      {initialsFromDisplayName(patient.fullName)}
    </span>
  );
}

function PatientOptionButton({
  patient,
  active,
  disabled,
  onSelect,
}: {
  patient: DoctorPatientLookupRow;
  active: boolean;
  disabled?: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={active}
      className={cn(
        "flex w-full items-start gap-3 border-b border-border/50 px-3 py-2.5 text-left text-sm last:border-b-0",
        active ? "bg-muted" : "hover:bg-muted/50",
      )}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onSelect}
      data-testid={`patient-search-option-${patient.id}`}
    >
      <PatientInitialsAvatar patient={patient} size="sm" className="mt-0.5" />
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-foreground">
          {patient.fullName}
        </span>
        {formatPatientSubtitle(patient) ? (
          <span className="block text-xs text-muted-foreground">
            {formatPatientSubtitle(patient)}
          </span>
        ) : null}
      </span>
    </button>
  );
}

export function PatientSearchSelect({
  value,
  selectedPatient,
  onPatientIdChange,
  onSelectedPatientChange,
  disabled,
  errorMessage,
}: PatientSearchSelectProps) {
  const [query, setQuery] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [panelPatients, setPanelPatients] = React.useState<DoctorPatientLookupRow[]>(
    [],
  );
  const [searchError, setSearchError] = React.useState<string | null>(null);
  const [highlightIndex, setHighlightIndex] = React.useState(-1);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const listRef = React.useRef<HTMLUListElement>(null);

  const runFetch = useDebouncedCallback(async (term: string) => {
    setLoading(true);
    setSearchError(null);
    try {
      const rows = await searchDoctorPatientsApi(term);
      setPanelPatients(rows);
      setHighlightIndex(rows.length > 0 ? 0 : -1);
    } catch {
      setPanelPatients([]);
      setHighlightIndex(-1);
      setSearchError("Could not load patients. Try again.");
    } finally {
      setLoading(false);
    }
  }, 300);

  const displayedPatients = React.useMemo(() => {
    const q = query.trim();
    if (q.length === 0) return panelPatients;
    if (q.length >= 2) return panelPatients;
    return panelPatients.filter((p) => patientMatchesQuery(p, q));
  }, [query, panelPatients]);

  React.useEffect(() => {
    if (!open || selectedPatient) return;
    const q = query.trim();
    if (q.length >= 2) {
      runFetch(q);
    }
    return () => runFetch.cancel();
  }, [query, open, selectedPatient, runFetch]);

  React.useEffect(() => {
    if (highlightIndex >= displayedPatients.length) {
      setHighlightIndex(displayedPatients.length > 0 ? 0 : -1);
    }
  }, [displayedPatients.length, highlightIndex]);

  async function loadDefaultPanel() {
    setLoading(true);
    setSearchError(null);
    try {
      const rows = await searchDoctorPatientsApi("");
      setPanelPatients(rows);
      setHighlightIndex(rows.length > 0 ? 0 : -1);
    } catch {
      setPanelPatients([]);
      setHighlightIndex(-1);
      setSearchError("Could not load patients. Try again.");
    } finally {
      setLoading(false);
    }
  }

  function handleFocus() {
    if (disabled || selectedPatient) return;
    setOpen(true);
    if (panelPatients.length === 0) {
      void loadDefaultPanel();
    }
  }

  function selectPatient(patient: DoctorPatientLookupRow) {
    onPatientIdChange(patient.id);
    onSelectedPatientChange(patient);
    setQuery("");
    setOpen(false);
    setHighlightIndex(-1);
  }

  function clearSelection() {
    onPatientIdChange("");
    onSelectedPatientChange(null);
    setQuery("");
    setOpen(false);
    setPanelPatients([]);
    setHighlightIndex(-1);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      setOpen(true);
      if (panelPatients.length === 0) void loadDefaultPanel();
      return;
    }
    if (!open) return;

    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      setHighlightIndex(-1);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (displayedPatients.length === 0) return;
      setHighlightIndex((i) =>
        i < displayedPatients.length - 1 ? i + 1 : 0
      );
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (displayedPatients.length === 0) return;
      setHighlightIndex((i) =>
        i > 0 ? i - 1 : displayedPatients.length - 1
      );
      return;
    }
    if (e.key === "Enter" && highlightIndex >= 0) {
      e.preventDefault();
      const picked = displayedPatients[highlightIndex];
      if (picked) selectPatient(picked);
    }
  }

  const showDropdown = open && !selectedPatient;

  return (
    <div className="space-y-2" data-testid="patient-search-select">
      <Label htmlFor="patient-search-input">Patient</Label>

      {selectedPatient ? (
        <div
          className="rounded-md border border-border bg-muted/20 px-3 py-3"
          data-testid="selected-patient-card"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <PatientInitialsAvatar patient={selectedPatient} />
              <div className="min-w-0">
                <p
                  className="font-medium text-foreground"
                  data-testid="selected-patient-name"
                >
                  {selectedPatient.fullName}
                </p>
                {formatPatientSubtitle(selectedPatient) ? (
                  <p className="text-xs text-muted-foreground">
                    {formatPatientSubtitle(selectedPatient)}
                  </p>
                ) : null}
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={clearSelection}
              data-testid="clear-selected-patient"
            >
              <X className="mr-1 h-4 w-4" />
              Change
            </Button>
          </div>
          <input
            type="hidden"
            name="patientId"
            value={value}
            data-testid="patient-id-hidden"
          />
        </div>
      ) : (
        <div className="relative">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              ref={inputRef}
              id="patient-search-input"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setOpen(true);
              }}
              onFocus={handleFocus}
              onKeyDown={handleKeyDown}
              placeholder="Search by name, record number, or email…"
              disabled={disabled}
              autoComplete="off"
              role="combobox"
              aria-expanded={showDropdown}
              aria-controls="patient-search-listbox"
              aria-autocomplete="list"
              className="pl-9"
              aria-invalid={Boolean(errorMessage)}
              data-testid="patient-search-input"
            />
            {loading ? (
              <Loader2
                className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground"
                aria-hidden
              />
            ) : null}
          </div>
          <input
            type="hidden"
            name="patientId"
            value={value}
            data-testid="patient-id-hidden"
          />

          {searchError ? (
            <p className="mt-2 text-sm text-destructive">{searchError}</p>
          ) : null}

          {showDropdown ? (
            <ul
              ref={listRef}
              id="patient-search-listbox"
              role="listbox"
              className="absolute z-50 mt-1 max-h-48 w-full overflow-y-auto rounded-md border border-border bg-background shadow-md"
              data-testid="patient-search-results"
            >
              {loading && panelPatients.length === 0 ? (
                <li className="px-3 py-3 text-sm text-muted-foreground">
                  Loading patients…
                </li>
              ) : displayedPatients.length === 0 ? (
                <li className="px-3 py-3 text-sm text-muted-foreground">
                  {query.trim().length >= 2
                    ? "No matching patients in your panel."
                    : "No patients linked to your workspace yet."}
                </li>
              ) : (
                displayedPatients.map((patient, index) => (
                  <li key={patient.id} role="presentation">
                    <PatientOptionButton
                      patient={patient}
                      active={index === highlightIndex}
                      disabled={disabled}
                      onSelect={() => selectPatient(patient)}
                    />
                  </li>
                ))
              )}
            </ul>
          ) : null}

          {!showDropdown && !searchError ? (
            <p className="mt-1 text-xs text-muted-foreground">
              Click to browse your patient panel, or type to filter.
            </p>
          ) : null}
        </div>
      )}

      {errorMessage ? (
        <p className="text-sm text-destructive" data-error-field="patientId">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}

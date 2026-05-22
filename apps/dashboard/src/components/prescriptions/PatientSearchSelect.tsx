/**
 * Prescriber patient picker for prescription draft creation.
 * Never surfaces raw UUID as the primary label.
 */

import * as React from "react";
import { Loader2, Search, UserRound, X } from "lucide-react";
import { useDebouncedCallback } from "use-debounce";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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

export function PatientSearchSelect({
  value,
  selectedPatient,
  onPatientIdChange,
  onSelectedPatientChange,
  disabled,
  errorMessage,
}: PatientSearchSelectProps) {
  const [query, setQuery] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [results, setResults] = React.useState<DoctorPatientLookupRow[]>([]);
  const [searchError, setSearchError] = React.useState<string | null>(null);

  const runSearch = useDebouncedCallback(async (term: string) => {
    const q = term.trim();
    if (q.length < 2) {
      setResults([]);
      setSearchError(null);
      return;
    }
    setLoading(true);
    setSearchError(null);
    try {
      const rows = await searchDoctorPatientsApi(q);
      setResults(rows);
    } catch {
      setResults([]);
      setSearchError("Could not load patients. Try again.");
    } finally {
      setLoading(false);
    }
  }, 300);

  React.useEffect(() => {
    if (!selectedPatient) {
      runSearch(query);
    }
    return () => runSearch.cancel();
  }, [query, selectedPatient, runSearch]);

  function selectPatient(patient: DoctorPatientLookupRow) {
    onPatientIdChange(patient.id);
    onSelectedPatientChange(patient);
    setQuery("");
    setResults([]);
  }

  function clearSelection() {
    onPatientIdChange("");
    onSelectedPatientChange(null);
    setQuery("");
    setResults([]);
  }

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
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <UserRound className="h-4 w-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="font-medium text-foreground" data-testid="selected-patient-name">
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
          <input type="hidden" name="patientId" value={value} data-testid="patient-id-hidden" />
        </div>
      ) : (
        <>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              id="patient-search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name, record number, or email…"
              disabled={disabled}
              autoComplete="off"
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
          <input type="hidden" name="patientId" value={value} data-testid="patient-id-hidden" />

          {searchError ? (
            <p className="text-sm text-destructive">{searchError}</p>
          ) : null}

          {query.trim().length >= 2 ? (
            <ul
              className="max-h-48 overflow-y-auto rounded-md border border-border bg-background"
              data-testid="patient-search-results"
            >
              {results.length === 0 && !loading ? (
                <li className="px-3 py-3 text-sm text-muted-foreground">
                  No matching patients in your panel.
                </li>
              ) : (
                results.map((patient) => (
                  <li key={patient.id}>
                    <button
                      type="button"
                      className="flex w-full items-start gap-3 border-b border-border/50 px-3 py-2.5 text-left text-sm last:border-b-0 hover:bg-muted/50"
                      disabled={disabled}
                      onClick={() => selectPatient(patient)}
                      data-testid={`patient-search-option-${patient.id}`}
                    >
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                        <UserRound className="h-4 w-4" aria-hidden />
                      </span>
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
                  </li>
                ))
              )}
            </ul>
          ) : query.trim().length > 0 ? (
            <p className="text-xs text-muted-foreground">
              Type at least 2 characters to search.
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Search patients from your authorized panel.
            </p>
          )}
        </>
      )}

      {errorMessage ? (
        <p className="text-sm text-destructive" data-error-field="patientId">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}

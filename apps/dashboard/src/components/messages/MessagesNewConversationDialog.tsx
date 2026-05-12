import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Search, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  fetchDoctorPatientConnectionsApi,
  fetchPharmacyPatientsApi,
  ensureClinicalConversationApi,
  type DoctorPatientConnectionRow,
  type PharmacyPatientRow,
} from "@/services/clinicalApi";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: "doctor" | "pharmacist";
  onConversationReady: (conversationId: string) => void;
};

function normalize(s: string | null | undefined): string {
  return (s || "").toLowerCase().trim();
}

/**
 * Opens from the pen button in Messages (reference UI): search workspace patients,
 * then ensure/open the clinical DM thread.
 */
const MessagesNewConversationDialog: React.FC<Props> = ({
  open,
  onOpenChange,
  role,
  onConversationReady,
}) => {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [doctorRows, setDoctorRows] = useState<DoctorPatientConnectionRow[]>([]);
  const [pharmacyRows, setPharmacyRows] = useState<PharmacyPatientRow[]>([]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        if (role === "doctor") {
          const rows = await fetchDoctorPatientConnectionsApi();
          if (!cancelled) {
            setDoctorRows(rows.filter((r) => r.status === "accepted"));
          }
        } else {
          const rows = await fetchPharmacyPatientsApi();
          if (!cancelled) setPharmacyRows(rows);
        }
      } catch (e) {
        console.error("[messages] patient directory load failed", e);
        if (!cancelled) {
          setDoctorRows([]);
          setPharmacyRows([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, role]);

  const filtered = useMemo(() => {
    const q = normalize(query);
    if (!q) return [];
    if (role === "doctor") {
      return doctorRows
        .filter((row) => {
          const name = normalize(row.patient?.full_name);
          const email = normalize(row.patient?.email);
          return name.includes(q) || email.includes(q);
        })
        .slice(0, 20);
    }
    return pharmacyRows
      .filter((row) => {
        const name = normalize(row.full_name);
        const email = normalize(row.email);
        return name.includes(q) || email.includes(q);
      })
      .slice(0, 20);
  }, [role, doctorRows, pharmacyRows, query]);

  const pickPatient = useCallback(
    async (patientId: string) => {
      setSaving(true);
      try {
        const conv = await ensureClinicalConversationApi({ patientId });
        onConversationReady(conv.id);
        onOpenChange(false);
        setQuery("");
      } catch (e) {
        console.error("[messages] ensure conversation from picker", e);
      } finally {
        setSaving(false);
      }
    },
    [onConversationReady, onOpenChange],
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md gap-4">
        <DialogHeader>
          <DialogTitle>New message</DialogTitle>
          <DialogDescription>
            Search for a patient linked to your workspace, then open a secure thread.
          </DialogDescription>
        </DialogHeader>
        <div
          className={cn(
            "flex items-center gap-2 rounded-lg border border-border/80 bg-muted/30 px-3 py-2",
            "focus-within:ring-2 focus-within:ring-violet-400/30 focus-within:ring-offset-1",
          )}
        >
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              role === "doctor"
                ? "Search patients by name or email…"
                : "Search pharmacy patients…"
            }
            disabled={saving}
            className="h-9 flex-1 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
          />
          {(loading || saving) && (
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground shrink-0" />
          )}
        </div>
        <div className="max-h-[min(60vh,22rem)] overflow-y-auto rounded-lg border border-border/60 bg-background">
          {!query.trim() ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">
              Type to search your patient list.
            </p>
          ) : filtered.length === 0 ? (
            <p className="px-3 py-4 text-sm text-muted-foreground">
              No matching patients in your workspace.
            </p>
          ) : (
            filtered.map((row) => {
              const id =
                role === "doctor"
                  ? (row as DoctorPatientConnectionRow).patient_id
                  : (row as PharmacyPatientRow).id;
              const label =
                role === "doctor"
                  ? (row as DoctorPatientConnectionRow).patient?.full_name || "Patient"
                  : (row as PharmacyPatientRow).full_name || "Patient";
              const email =
                role === "doctor"
                  ? (row as DoctorPatientConnectionRow).patient?.email
                  : (row as PharmacyPatientRow).email;
              return (
                <button
                  key={id}
                  type="button"
                  disabled={saving}
                  className="flex w-full items-start gap-3 border-b border-border/50 px-3 py-2.5 text-left text-sm last:border-b-0 hover:bg-muted/50"
                  onClick={() => void pickPatient(id)}
                >
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-100 text-violet-700">
                    <UserRound className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-foreground line-clamp-1">
                      {label}
                    </span>
                    {email ? (
                      <span className="block text-xs text-muted-foreground line-clamp-1">
                        {email}
                      </span>
                    ) : null}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default MessagesNewConversationDialog;

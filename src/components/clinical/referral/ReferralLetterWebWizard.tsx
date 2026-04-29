/**
 * Referral to a colleague: patient → details (incl. recipient doctor) → preview (template like mobile) → save API → mark sent.
 */
import React, { useEffect, useMemo, useState } from "react";
import { Search, User, CheckCircle2, Mail, PenLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/use-toast";
import { useAuth } from "@/hooks/auth/useAuth";
import {
  createReferralLetterApi,
  fetchDoctorPatientConnectionsApi,
  fetchReferralLettersApi,
  sendReferralLetterApi,
  type DoctorPatientConnectionRow,
  type ReferralLetterRow,
} from "@/services/clinicalApi";
import { fetchDoctorDirectoryNeon, type NeonDoctorDirectoryRow } from "@/services/publicDiscoverApi";
import { cn } from "@/lib/utils";

const LETTER_TYPES = [
  { id: "specialist", name: "Specialist referral", reason: "Further evaluation" },
  { id: "cardiology", name: "Cardiology", reason: "Cardiac evaluation" },
  { id: "radiology", name: "Radiology", reason: "Radiological examination" },
  { id: "blood-test", name: "Blood test", reason: "Laboratory investigation" },
];

function LocalLetterPreview({
  authorName,
  authorSpecialty,
  recipientName,
  recipientSpecialty,
  patientName,
  patientId,
  letterTypeLabel,
  reason,
  notes,
  dateLine,
}: {
  authorName: string;
  authorSpecialty: string;
  recipientName: string;
  recipientSpecialty: string;
  patientName: string;
  patientId: string;
  letterTypeLabel: string;
  reason: string;
  notes: string;
  dateLine: string;
}) {
  return (
    <div className="rounded-2xl border border-border/80 bg-card p-6 shadow-sm space-y-4 text-foreground max-w-2xl">
      <div className="border-b border-border pb-4">
        <h3 className="font-semibold text-lg">{authorName || "—"}</h3>
        <p className="text-sm text-muted-foreground">
          {authorSpecialty || "Clinician"}
        </p>
      </div>
      <p className="text-sm text-muted-foreground">{dateLine}</p>
      <p className="text-sm">
        <strong>To:</strong> {recipientName || "—"}
        {recipientSpecialty
          ? `, ${recipientSpecialty}`
          : null}
      </p>
      <p className="text-sm">
        <strong>Re:</strong> {patientName} — {patientId}
      </p>
      <p className="text-sm">
        <strong>Referral type:</strong> {letterTypeLabel}
      </p>
      <p className="text-sm">
        I am referring the above patient for <strong>{reason || "further care"}</strong>.
      </p>
      {notes ? (
        <>
          <p className="text-sm font-semibold mt-2">Clinical details</p>
          <p className="text-sm whitespace-pre-wrap border-l-2 border-primary pl-3">
            {notes}
          </p>
        </>
      ) : null}
      <p className="text-sm mt-4">Thank you for your attention.</p>
      <div className="pt-4 border-t border-border">
        <p className="font-semibold">{authorName || "—"}</p>
      </div>
    </div>
  );
}

const ReferralLetterWebWizard: React.FC = () => {
  const { profile } = useAuth();
  const [step, setStep] = useState<"select" | "details" | "preview">("select");
  const [connections, setConnections] = useState<DoctorPatientConnectionRow[]>([]);
  const [colleagues, setColleagues] = useState<NeonDoctorDirectoryRow[]>([]);
  const [colleagueQ, setColleagueQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<DoctorPatientConnectionRow | null>(null);
  const [form, setForm] = useState({
    letterType: "",
    reason: "",
    notes: "",
    recipientDoctorName: "",
    recipientSpecialty: "",
    authorSpecialty: "General practitioner",
  });
  const [letter, setLetter] = useState<ReferralLetterRow | null>(null);
  const [sending, setSending] = useState(false);
  const [saving, setSaving] = useState(false);
  const [list, setList] = useState<ReferralLetterRow[]>([]);

  const dateLine = useMemo(
    () =>
      new Date().toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
    [],
  );

  useEffect(() => {
    void (async () => {
      try {
        setLoading(true);
        const [conns, letters, directory] = await Promise.all([
          fetchDoctorPatientConnectionsApi(),
          fetchReferralLettersApi().catch(() => [] as ReferralLetterRow[]),
          fetchDoctorDirectoryNeon().catch(() => [] as NeonDoctorDirectoryRow[]),
        ]);
        setConnections(conns.filter((c) => c.status === "accepted"));
        setList(letters);
        setColleagues(directory);
      } catch (e) {
        toast({
          variant: "destructive",
          title: "Could not load",
          description: e instanceof Error ? e.message : "Try again",
        });
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return connections.filter(
      (c) =>
        c.patient?.full_name?.toLowerCase().includes(q) ||
        c.patient_id.toLowerCase().includes(q),
    );
  }, [connections, search]);

  const filteredColleagues = useMemo(() => {
    const q = colleagueQ.trim().toLowerCase();
    if (!q) return colleagues.slice(0, 20);
    return colleagues
      .filter(
        (d) =>
          d.full_name?.toLowerCase().includes(q) ||
          d.id.toLowerCase().includes(q) ||
          d.city?.toLowerCase().includes(q),
      )
      .slice(0, 20);
  }, [colleagueQ, colleagues]);

  const letterTypeLabel = useMemo(
    () => LETTER_TYPES.find((t) => t.id === form.letterType)?.name || form.letterType,
    [form.letterType],
  );

  const onSaveToRecord = async () => {
    if (!selected || !form.letterType) {
      toast({ variant: "destructive", title: "Select a patient and letter type" });
      return;
    }
    if (!form.recipientDoctorName?.trim()) {
      toast({ variant: "destructive", title: "Add the colleague you are writing to" });
      return;
    }
    setSaving(true);
    try {
      const lt = LETTER_TYPES.find((t) => t.id === form.letterType);
      const l = await createReferralLetterApi({
        patient_id: selected.patient_id,
        letter_type: lt?.name || form.letterType,
        reason: form.reason || lt?.reason || "",
        notes: form.notes,
        recipient_doctor_name: form.recipientDoctorName.trim(),
        recipient_specialty: form.recipientSpecialty?.trim() || undefined,
        author_specialty: form.authorSpecialty?.trim() || "General practitioner",
      });
      setLetter(l);
      const again = await fetchReferralLettersApi();
      setList(again);
      toast({ title: "Saved", description: "Draft stored. Mark as sent when ready." });
    } catch (e) {
      toast({
        variant: "destructive",
        title: "Could not save",
        description: e instanceof Error ? e.message : "Try again",
      });
    } finally {
      setSaving(false);
    }
  };

  const authorName = profile?.full_name || "—";

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Referral letter</h2>
        <p className="text-sm text-muted-foreground mt-1">
          Choose a patient, the colleague you are writing to, then preview the same letter
          template as on mobile before saving. Sent letters appear in the patient&apos;s file.
        </p>
      </div>

      {list.length > 0 && step === "select" && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Recent drafts &amp; sent</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="text-sm space-y-2 max-h-40 overflow-y-auto">
              {list.slice(0, 8).map((r) => (
                <li
                  key={r.id}
                  className="flex justify-between border-b border-border/60 py-1"
                >
                  <span>
                    {r.letter_type} — {r.patient_full_name || r.patient_id}
                  </span>
                  <span className="text-muted-foreground">{r.status}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {step === "select" && (
        <div className="space-y-4">
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading patients…</p>
          ) : (
            <>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="pl-9"
                  placeholder="Search by name or id…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {filtered.map((c) => (
                  <button
                    type="button"
                    key={c.id}
                    onClick={() => {
                      setSelected(c);
                      setStep("details");
                    }}
                    className="w-full text-left rounded-lg border p-3 hover:bg-muted/50 flex gap-3 items-center"
                  >
                    <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                      <User className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <p className="font-medium">{c.patient?.full_name || "Patient"}</p>
                      <p className="text-xs text-muted-foreground">{c.patient_id}</p>
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {step === "details" && selected && (
        <Card>
          <CardHeader>
            <CardTitle>Letter details</CardTitle>
            <p className="text-sm text-muted-foreground">
              Patient: {selected.patient?.full_name} ({selected.patient_id})
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div
              className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm"
            >
              <strong>From (you):</strong> {authorName} — adjust specialty below.
            </div>
            <div>
              <Label htmlFor="authorSpec">Your specialty</Label>
              <Input
                id="authorSpec"
                value={form.authorSpecialty}
                onChange={(e) => setForm((f) => ({ ...f, authorSpecialty: e.target.value }))}
                className="mt-1"
                placeholder="e.g. General practitioner"
              />
            </div>
            <div>
              <Label>Colleague (recipient)</Label>
              <p className="text-xs text-muted-foreground mb-1">
                Search the directory or type a name manually.
              </p>
              <Input
                value={colleagueQ}
                onChange={(e) => setColleagueQ(e.target.value)}
                placeholder="Search Mediloop doctors…"
                className="mb-2"
              />
              <div className="max-h-36 overflow-y-auto rounded border divide-y text-sm">
                {filteredColleagues.map((d) => (
                  <button
                    type="button"
                    key={d.id}
                    className={cn(
                      "w-full text-left px-2 py-1.5 hover:bg-muted/60",
                      form.recipientDoctorName === (d.full_name || "") && "bg-muted",
                    )}
                    onClick={() => {
                      setForm((f) => ({
                        ...f,
                        recipientDoctorName: d.full_name || "Colleague",
                        recipientSpecialty: f.recipientSpecialty,
                      }));
                      setColleagueQ(d.full_name || "");
                    }}
                  >
                    {d.full_name || d.id} {d.city ? `· ${d.city}` : ""}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <Label htmlFor="recName">Recipient name (required)</Label>
              <Input
                id="recName"
                value={form.recipientDoctorName}
                onChange={(e) =>
                  setForm((f) => ({ ...f, recipientDoctorName: e.target.value }))
                }
                className="mt-1"
                placeholder="Dr. …"
              />
            </div>
            <div>
              <Label htmlFor="recSpec">Their specialty (optional)</Label>
              <Input
                id="recSpec"
                value={form.recipientSpecialty}
                onChange={(e) =>
                  setForm((f) => ({ ...f, recipientSpecialty: e.target.value }))
                }
                className="mt-1"
                placeholder="e.g. Cardiology"
              />
            </div>
            <div>
              <Label>Letter type</Label>
              <div className="grid sm:grid-cols-2 gap-2 mt-2">
                {LETTER_TYPES.map((t) => (
                  <button
                    type="button"
                    key={t.id}
                    onClick={() =>
                      setForm((f) => ({ ...f, letterType: t.id, reason: t.reason }))
                    }
                    className={`rounded-lg border p-3 text-left text-sm ${
                      form.letterType === t.id
                        ? "border-primary bg-primary/5"
                        : "hover:bg-muted/40"
                    }`}
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <Label htmlFor="reason">Reason for referral</Label>
              <Textarea
                id="reason"
                value={form.reason}
                onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
                className="mt-1"
                rows={3}
              />
            </div>
            <div>
              <Label htmlFor="notes">Clinical notes</Label>
              <Textarea
                id="notes"
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                className="mt-1"
                rows={3}
              />
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => setStep("select")}>
                Back
              </Button>
              <Button
                type="button"
                variant="default"
                onClick={() => {
                  if (!form.recipientDoctorName?.trim()) {
                    toast({ variant: "destructive", title: "Set recipient name" });
                    return;
                  }
                  if (!form.letterType) {
                    toast({ variant: "destructive", title: "Choose letter type" });
                    return;
                  }
                  setLetter(null);
                  setStep("preview");
                }}
              >
                <PenLine className="h-4 w-4 mr-2" />
                Preview letter
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {step === "preview" && selected && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
              {letter ? "Saved draft" : "Preview"}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {letter?.body_html ? (
              <div
                className="prose prose-sm max-w-none border rounded-md p-4 bg-muted/30"
                // eslint-disable-next-line react/no-danger
                dangerouslySetInnerHTML={{ __html: letter.body_html }}
              />
            ) : (
              <LocalLetterPreview
                authorName={authorName}
                authorSpecialty={form.authorSpecialty}
                recipientName={form.recipientDoctorName}
                recipientSpecialty={form.recipientSpecialty}
                patientName={selected.patient?.full_name || "Patient"}
                patientId={selected.patient_id}
                letterTypeLabel={letterTypeLabel}
                reason={form.reason}
                notes={form.notes}
                dateLine={dateLine}
              />
            )}

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep(letter ? "select" : "details")}
              >
                {letter ? "Done" : "Back to edit"}
              </Button>
              {!letter && (
                <Button
                  type="button"
                  disabled={saving}
                  onClick={() => void onSaveToRecord()}
                >
                  {saving ? "Saving…" : "Save to record"}
                </Button>
              )}
              {letter?.status === "draft" && (
                <Button
                  type="button"
                  disabled={sending}
                  onClick={() => {
                    setSending(true);
                    void (async () => {
                      try {
                        const u = await sendReferralLetterApi(letter.id);
                        setLetter(u);
                        const again = await fetchReferralLettersApi();
                        setList(again);
                        toast({
                          title: "Sent",
                          description: "The patient can see this letter in their file.",
                        });
                      } catch (e) {
                        toast({
                          variant: "destructive",
                          title: "Failed",
                          description: e instanceof Error ? e.message : "",
                        });
                      } finally {
                        setSending(false);
                      }
                    })();
                  }}
                >
                  <Mail className="h-4 w-4 mr-2" />
                  Mark as sent
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default ReferralLetterWebWizard;

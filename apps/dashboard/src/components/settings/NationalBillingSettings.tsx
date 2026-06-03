import React, { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/components/ui/use-toast";
import { getNationalBillingLabel } from "@/lib/nationalBillingCopy";
import {
  fetchNationalBillingStatusApi,
  submitNationalBillingLinkApi,
  type NationalProviderLink,
} from "@/services/nationalBillingApi";

const NationalBillingSettings: React.FC = () => {
  const { toast } = useToast();
  const [link, setLink] = useState<NationalProviderLink | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [jurisdiction, setJurisdiction] = useState<"LU" | "FR">("LU");
  const [providerId, setProviderId] = useState("");
  const [establishmentId, setEstablishmentId] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const row = await fetchNationalBillingStatusApi();
      setLink(row);
      setJurisdiction(row.jurisdiction);
      setProviderId(row.nationalProviderId ?? "");
      setEstablishmentId(row.nationalEstablishmentId ?? "");
    } catch (e) {
      toast({
        title: "Could not load national billing",
        description: e instanceof Error ? e.message : "Unknown error",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const updated = await submitNationalBillingLinkApi({
        jurisdiction,
        nationalProviderId: providerId.trim(),
        nationalEstablishmentId: establishmentId.trim() || null,
      });
      setLink(updated);
      toast({
        title: "Link request submitted",
        description: getNationalBillingLabel(updated.nationalLinkStatus),
      });
    } catch (err) {
      toast({
        title: "Could not submit link request",
        description: err instanceof Error ? err.message : "Unknown error",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <p className="text-sm text-muted-foreground flex items-center gap-2">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading national billing…
      </p>
    );
  }

  const status = link?.nationalLinkStatus ?? "not_linked";
  const statusLabel = getNationalBillingLabel(status);

  return (
    <div className="space-y-6" data-testid="national-billing-settings">
      <Alert>
        <AlertDescription>
          Link your existing national provider profile using official IDs only.
          Mediloop does not store CNS or eSanté portal passwords. Reimbursement
          claims remain disabled until CNS API integration is enabled platform-wide.
        </AlertDescription>
      </Alert>

      <div className="rounded-md border p-4 space-y-1">
        <p className="text-sm font-medium">Current status</p>
        <p className="text-lg" data-testid="national-billing-status-label">
          {statusLabel}
        </p>
        {link?.verifiedAt ? (
          <p className="text-xs text-muted-foreground">
            Verified at {new Date(link.verifiedAt).toLocaleString()}
            {link.verificationSource ? ` (${link.verificationSource})` : ""}
          </p>
        ) : null}
        {link?.verificationNotes && status === "pending_verification" ? (
          <p className="text-xs text-muted-foreground">{link.verificationNotes}</p>
        ) : null}
      </div>

      <form onSubmit={onSubmit} className="space-y-4 max-w-lg">
        <div className="space-y-2">
          <Label htmlFor="jurisdiction">Jurisdiction</Label>
          <Select
            value={jurisdiction}
            onValueChange={(v) => setJurisdiction(v === "FR" ? "FR" : "LU")}
          >
            <SelectTrigger id="jurisdiction">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="LU">Luxembourg (CNS)</SelectItem>
              <SelectItem value="FR" disabled>
                France (CPAM) — coming later
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="nationalProviderId">National provider ID</Label>
          <Input
            id="nationalProviderId"
            value={providerId}
            onChange={(e) => setProviderId(e.target.value)}
            placeholder="Your CNS provider identifier"
            required
            maxLength={128}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="nationalEstablishmentId">
            National establishment ID (optional)
          </Label>
          <Input
            id="nationalEstablishmentId"
            value={establishmentId}
            onChange={(e) => setEstablishmentId(e.target.value)}
            placeholder="Pharmacy or practice establishment id"
            maxLength={128}
          />
        </div>

        <Button type="submit" disabled={submitting || !providerId.trim()}>
          {submitting ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Submitting…
            </>
          ) : (
            "Submit for verification"
          )}
        </Button>
      </form>
    </div>
  );
};

export default NationalBillingSettings;

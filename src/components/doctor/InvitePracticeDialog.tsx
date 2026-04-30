import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/use-toast";
import { postPracticeInviteFromDirectoryApi } from "@/services/clinicalApi";
import { Loader2 } from "lucide-react";

export interface InvitePracticeDoctor {
  id: string;
  full_name: string;
  city?: string | null;
  address?: string | null;
  phone?: string | null;
  source?: "database" | "overpass";
}

interface InvitePracticeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  doctor: InvitePracticeDoctor | null;
}

export function InvitePracticeDialog({
  open,
  onOpenChange,
  doctor,
}: InvitePracticeDialogProps) {
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const reset = () => {
    setContactEmail("");
    setContactPhone("");
    setMessage("");
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const onSubmit = async () => {
    if (!doctor || doctor.source !== "overpass") return;
    setSubmitting(true);
    try {
      const res = await postPracticeInviteFromDirectoryApi({
        listing_external_id: doctor.id,
        listing_source: "overpass",
        practice_name: doctor.full_name,
        practice_address: doctor.address || undefined,
        practice_city: doctor.city || undefined,
        practice_phone: doctor.phone || undefined,
        contact_email: contactEmail.trim() || undefined,
        contact_phone: contactPhone.trim() || undefined,
        message: message.trim() || undefined,
      });

      if (res.email_sent) {
        toast({
          title: "Invite sent",
          description: "We emailed the practice with a link to join Mediloop.",
        });
      } else {
        try {
          await navigator.clipboard.writeText(res.signup_url);
          toast({
            title: "Invite created",
            description:
              "Email was not sent automatically. The signup link was copied to your clipboard—share it with the practice.",
          });
        } catch {
          toast({
            title: "Invite created",
            description: res.signup_url,
          });
        }
      }
      handleOpenChange(false);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Something went wrong";
      toast({
        variant: "destructive",
        title: "Could not send invite",
        description: msg,
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (!doctor) return null;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invite practice to Mediloop</DialogTitle>
          <DialogDescription>
            Send an invitation for{" "}
            <span className="font-medium text-foreground">{doctor.full_name}</span>{" "}
            to register as a doctor. Optional: add a practice email so we can send
            the link for you.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <div className="rounded-md border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
            {doctor.address && doctor.address !== "Address not available" && (
              <p>{doctor.address}</p>
            )}
            {doctor.city && <p>{doctor.city}</p>}
            {doctor.phone && <p>{doctor.phone}</p>}
            {(!doctor.address || doctor.address === "Address not available") &&
              !doctor.city &&
              !doctor.phone && <p>No address on file for this listing.</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="invite-email">Practice email (optional)</Label>
            <Input
              id="invite-email"
              type="email"
              autoComplete="email"
              placeholder="reception@clinic.example"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="invite-phone">Practice phone (optional)</Label>
            <Input
              id="invite-phone"
              type="tel"
              placeholder="+352 …"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="invite-message">Message to the practice (optional)</Label>
            <Textarea
              id="invite-message"
              rows={3}
              placeholder="e.g. You are my GP and I would like to use Mediloop with you."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button type="button" onClick={() => void onSubmit()} disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Sending…
              </>
            ) : (
              "Send invite"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

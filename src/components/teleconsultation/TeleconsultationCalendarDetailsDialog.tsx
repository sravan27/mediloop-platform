import React, { useMemo, useState } from "react";
import { format } from "date-fns";
import {
  CalendarClock,
  Copy,
  Expand,
  Minimize2,
  User,
  Video,
} from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/components/ui/use-toast";
import type { Teleconsultation } from "@/types/clinical";
import StatusBadge from "./StatusBadge";
import {
  appointmentKindFromReason,
  appointmentKindLabel,
  parseConsultationReason,
} from "./consultationReasonDisplay";

interface TeleconsultationCalendarDetailsDialogProps {
  open: boolean;
  consultation: Teleconsultation | null;
  onOpenChange: (open: boolean) => void;
  onJoinTeleconsultation?: (consultation: Teleconsultation) => void;
}

function resolveMeetingLink(consultation: Teleconsultation): string {
  const room = consultation.room_id?.trim() ?? "";
  if (room.startsWith("http://") || room.startsWith("https://")) {
    return room;
  }
  if (typeof window !== "undefined") {
    return `${window.location.origin}/teleconsultation/workspace/${encodeURIComponent(consultation.id)}`;
  }
  return `/teleconsultation/workspace/${encodeURIComponent(consultation.id)}`;
}

const TeleconsultationCalendarDetailsDialog: React.FC<
  TeleconsultationCalendarDetailsDialogProps
> = ({ open, consultation, onOpenChange, onJoinTeleconsultation }) => {
  const [expanded, setExpanded] = useState(false);

  const parsed = useMemo(
    () => parseConsultationReason(consultation?.reason),
    [consultation?.reason],
  );
  const kind = useMemo(
    () => (consultation ? appointmentKindFromReason(consultation.reason) : "teleconsultation"),
    [consultation],
  );
  const meetingLink = useMemo(
    () => (consultation ? resolveMeetingLink(consultation) : ""),
    [consultation],
  );

  if (!consultation) return null;

  const start = new Date(consultation.start_time);
  const end = new Date(consultation.end_time);
  const counterpart =
    consultation.patient?.full_name?.trim() ||
    consultation.doctor?.full_name?.trim() ||
    "Unknown participant";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={
          expanded
            ? "h-screen w-screen max-h-screen max-w-screen rounded-none"
            : "max-h-[90vh] max-w-3xl overflow-y-auto"
        }
      >
        <DialogHeader>
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">My calendar</p>
              <DialogTitle className="text-left text-2xl font-semibold">
                {parsed.title}
              </DialogTitle>
              <div className="flex items-center gap-2">
                <Badge variant="secondary">{appointmentKindLabel(kind)}</Badge>
                <StatusBadge status={consultation.status} />
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => setExpanded((prev) => !prev)}
              aria-label={expanded ? "Collapse details popup" : "Expand details popup"}
            >
              {expanded ? <Minimize2 className="h-4 w-4" /> : <Expand className="h-4 w-4" />}
            </Button>
          </div>
        </DialogHeader>

        <div className="space-y-4">
          <div className="rounded-md border bg-muted/20 p-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <CalendarClock className="h-4 w-4" />
              {format(start, "d MMMM yyyy HH:mm")} - {format(end, "HH:mm")}
            </div>
          </div>

          <div className="rounded-md border bg-muted/20 p-3">
            <p className="mb-1 text-xs uppercase tracking-wide text-muted-foreground">
              Teleconsultation link
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={meetingLink}
                target="_blank"
                rel="noreferrer"
                className="truncate text-sm text-primary underline"
              >
                {meetingLink}
              </a>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={async () => {
                  await navigator.clipboard.writeText(meetingLink);
                  toast({ title: "Link copied" });
                }}
              >
                <Copy className="mr-2 h-4 w-4" />
                Copy
              </Button>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-md border bg-muted/20 p-3">
              <p className="mb-1 text-xs uppercase tracking-wide text-muted-foreground">
                Participant
              </p>
              <p className="inline-flex items-center gap-2 text-sm font-medium">
                <User className="h-4 w-4" />
                {counterpart}
              </p>
            </div>
            <div className="rounded-md border bg-muted/20 p-3">
              <p className="mb-1 text-xs uppercase tracking-wide text-muted-foreground">
                Consultation id
              </p>
              <p className="break-all font-mono text-xs">{consultation.id}</p>
            </div>
          </div>

          {parsed.detail.trim().length > 0 && (
            <div className="rounded-md border bg-muted/20 p-3">
              <p className="mb-1 text-xs uppercase tracking-wide text-muted-foreground">
                Notes
              </p>
              <p className="whitespace-pre-wrap text-sm">{parsed.detail}</p>
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Close
            </Button>
            {onJoinTeleconsultation && (
              <Button
                type="button"
                variant="success"
                onClick={() => onJoinTeleconsultation(consultation)}
              >
                <Video className="mr-2 h-4 w-4" />
                Join
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default TeleconsultationCalendarDetailsDialog;

import React, { useCallback, useRef } from "react";
import { Button } from "@/components/ui/button";
import { ChevronLeft, User } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { format } from "date-fns";
import TeleconsultationJitsiEmbed from "@/components/teleconsultation/TeleconsultationJitsiEmbed";
import TeleconsultationSessionTimer from "@/components/teleconsultation/TeleconsultationSessionTimer";
import { useTeleconsultationJitsiJoin } from "@/hooks/teleconsultation/useTeleconsultationJitsiJoin";
import { toast } from "@/components/ui/use-toast";

interface JitsiMeetingRoomProps {
  teleconsultationId: string;
  onClose: () => void;
  patientName?: string;
  doctorName?: string;
}

const JitsiMeetingRoom: React.FC<JitsiMeetingRoomProps> = ({
  teleconsultationId,
  onClose,
  patientName,
  doctorName,
}) => {
  const closedRef = useRef(false);

  const {
    phase,
    errorMessage,
    access,
    details,
    embedMounted: joinEmbedMounted,
    now,
    joinEarlyMs,
    runFinalize,
    onConferenceJoined,
  } = useTeleconsultationJitsiJoin(teleconsultationId);

  const safeClose = useCallback(() => {
    if (closedRef.current) return;
    closedRef.current = true;
    onClose();
  }, [onClose]);

  const handleMeetingClose = useCallback(async () => {
    await runFinalize();
    safeClose();
  }, [runFinalize, safeClose]);

  const handleTimeExpired = useCallback(() => {
    toast({
      title: "Scheduled time ended",
      description: "The teleconsultation session has reached its scheduled end.",
    });
    void runFinalize().then(safeClose);
  }, [runFinalize, safeClose]);

  if (phase === "error") {
    return (
      <div className="flex h-screen flex-col p-6">
        <Button variant="ghost" size="sm" className="mb-4 self-start" onClick={onClose}>
          <ChevronLeft className="mr-1 h-4 w-4" /> Back
        </Button>
        <p className="text-destructive">{errorMessage || "Unable to join teleconsultation."}</p>
      </div>
    );
  }

  if (phase === "loading" || !details) {
    return (
      <div className="flex h-screen flex-col items-center justify-center">
        <div className="mb-3 h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        <p className="text-muted-foreground">Loading teleconsultation…</p>
      </div>
    );
  }

  const startMs = details.startTime.getTime();
  const opensInSec = Math.max(0, Math.ceil((startMs - joinEarlyMs - now) / 1000));
  const waitingForWindow = now < startMs - joinEarlyMs;

  return (
    <div className="flex h-screen flex-col">
      <header className="border-b bg-background px-4 py-2">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <Button variant="ghost" size="sm" onClick={() => void handleMeetingClose()}>
            <ChevronLeft className="mr-1 h-4 w-4" /> Back
          </Button>

          <div className="min-w-0 flex-1 text-center text-sm font-medium">
            {details.reason || "Teleconsultation"}
          </div>

          <div className="text-sm text-muted-foreground">
            {format(details.startTime, "MMM d, h:mm a")} –{" "}
            {format(details.endTime, "h:mm a")}
          </div>
        </div>
        {waitingForWindow && (
          <div className="mx-auto mt-2 max-w-2xl rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-center text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-50">
            The video room opens{" "}
            <span className="font-semibold">
              {opensInSec < 60
                ? `in ${opensInSec}s`
                : `in ${Math.ceil(opensInSec / 60)} min`}{" "}
            </span>
            (scheduled start, small grace for clock sync).
          </div>
        )}
        {access && joinEmbedMounted && (
          <div className="mx-auto mt-2 w-full max-w-md">
            <TeleconsultationSessionTimer
              scheduledStart={details.startTime}
              scheduledEnd={details.endTime}
              onTimeExpired={handleTimeExpired}
            />
          </div>
        )}
      </header>

      <div className="grid min-h-0 flex-grow grid-cols-1 gap-4 p-4 lg:grid-cols-4">
        <div className="min-h-[400px] lg:col-span-3">
          {waitingForWindow && (
            <div className="flex h-full min-h-[400px] items-center justify-center rounded-md border bg-muted/20 text-muted-foreground">
              Waiting for scheduled start…
            </div>
          )}
          {!waitingForWindow && !access && (
            <div className="flex h-full min-h-[400px] items-center justify-center rounded-md border bg-muted/20">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
          )}
          {access && joinEmbedMounted && (
            <TeleconsultationJitsiEmbed
              access={access}
              onJoined={onConferenceJoined}
              onReadyToClose={() => {
                void runFinalize().then(safeClose);
              }}
            />
          )}
        </div>

        <div className="lg:col-span-1">
          <Card>
            <CardHeader>
              <CardTitle>Teleconsultation</CardTitle>
              <CardDescription>{details.reason || "Online appointment"}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div>
                  <p className="mb-1 text-sm text-muted-foreground">Time</p>
                  <p className="font-medium">
                    {format(details.startTime, "MMMM d, yyyy")}
                    <br />
                    {format(details.startTime, "h:mm a")} –{" "}
                    {format(details.endTime, "h:mm a")}
                  </p>
                </div>

                <div>
                  <p className="mb-1 text-sm text-muted-foreground">Doctor</p>
                  <div className="flex items-center">
                    <User className="mr-2 h-4 w-4 text-muted-foreground" />
                    <p className="font-medium">{doctorName || "Doctor"}</p>
                  </div>
                </div>

                <div>
                  <p className="mb-1 text-sm text-muted-foreground">Patient</p>
                  <div className="flex items-center">
                    <User className="mr-2 h-4 w-4 text-muted-foreground" />
                    <p className="font-medium">{patientName || "Patient"}</p>
                  </div>
                </div>
              </div>
            </CardContent>
            <CardFooter>
              <Button
                variant="destructive"
                className="w-full"
                onClick={() => void handleMeetingClose()}
              >
                End consultation
              </Button>
            </CardFooter>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default JitsiMeetingRoom;

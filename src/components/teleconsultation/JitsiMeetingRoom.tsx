
import React, { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ChevronLeft, User } from "lucide-react";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { format } from "date-fns";
import TeleconsultationJitsiEmbed from "@/components/teleconsultation/TeleconsultationJitsiEmbed";
import {
  fetchTeleconsultationByIdApi,
  patchTeleconsultationApi,
  postTeleconsultationJitsiAccessTokenApi,
} from "@/services/clinicalApi";
import type { TeleconsultationJitsiAccessResponse } from "@/types/clinical";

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
  const [phase, setPhase] = useState<"loading" | "ready" | "error">("loading");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [access, setAccess] = useState<TeleconsultationJitsiAccessResponse | null>(null);
  const [details, setDetails] = useState<{
    startTime: Date;
    endTime: Date;
    reason: string;
  } | null>(null);

  const markCompleted = useCallback(async () => {
    try {
      await patchTeleconsultationApi(teleconsultationId, { status: "completed" });
    } catch (e) {
      console.error("[JitsiMeetingRoom] Failed to mark consultation completed:", e);
    }
  }, [teleconsultationId]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        setPhase("loading");
        setErrorMessage(null);
        const [tc, tokenPayload] = await Promise.all([
          fetchTeleconsultationByIdApi(teleconsultationId),
          postTeleconsultationJitsiAccessTokenApi(teleconsultationId),
        ]);
        if (!alive) return;
        setAccess(tokenPayload);
        setDetails({
          startTime: new Date(tc.start_time),
          endTime: new Date(tc.end_time),
          reason: tc.reason || "Teleconsultation",
        });
        setPhase("ready");
      } catch (err) {
        if (!alive) return;
        setPhase("error");
        setErrorMessage(err instanceof Error ? err.message : "Failed to start teleconsultation");
      }
    })();
    return () => {
      alive = false;
    };
  }, [teleconsultationId]);

  const handleMeetingClose = () => {
    void markCompleted();
    onClose();
  };

  if (phase === "error") {
    return (
      <div className="flex flex-col h-screen p-6">
        <Button variant="ghost" size="sm" className="self-start mb-4" onClick={handleMeetingClose}>
          <ChevronLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <p className="text-destructive">{errorMessage || "Unable to join teleconsultation."}</p>
      </div>
    );
  }

  if (phase === "loading" || !access) {
    return (
      <div className="flex flex-col h-screen items-center justify-center">
        <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full mb-3" />
        <p className="text-muted-foreground">Preparing secure video room…</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-screen">
      <header className="bg-background border-b py-2 px-4">
        <div className="max-w-7xl mx-auto flex justify-between items-center">
          <Button variant="ghost" size="sm" onClick={handleMeetingClose}>
            <ChevronLeft className="h-4 w-4 mr-1" /> Back
          </Button>

          <div className="font-medium text-sm">
            {details?.reason || "Teleconsultation"}
          </div>

          <div className="flex items-center space-x-2 text-sm text-muted-foreground">
            {details && (
              <span>
                {format(details.startTime, "MMM d, h:mm a")} –{" "}
                {format(details.endTime, "h:mm a")}
              </span>
            )}
          </div>
        </div>
      </header>

      <div className="flex-grow grid grid-cols-1 lg:grid-cols-4 gap-4 p-4 min-h-0">
        <div className="lg:col-span-3 min-h-[400px]">
          <TeleconsultationJitsiEmbed
            access={access}
            onReadyToClose={() => {
              void markCompleted();
              onClose();
            }}
            onLeft={() => {
              void markCompleted();
            }}
          />
        </div>

        <div className="lg:col-span-1">
          <Card>
            <CardHeader>
              <CardTitle>Teleconsultation</CardTitle>
              <CardDescription>
                {details?.reason || "Online appointment"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div>
                  <p className="text-sm text-muted-foreground mb-1">Time</p>
                  <p className="font-medium">
                    {details && (
                      <>
                        {format(details.startTime, "MMMM d, yyyy")}
                        <br />
                        {format(details.startTime, "h:mm a")} –{" "}
                        {format(details.endTime, "h:mm a")}
                      </>
                    )}
                  </p>
                </div>

                <div>
                  <p className="text-sm text-muted-foreground mb-1">Doctor</p>
                  <div className="flex items-center">
                    <User className="h-4 w-4 mr-2 text-muted-foreground" />
                    <p className="font-medium">{doctorName || "Doctor"}</p>
                  </div>
                </div>

                <div>
                  <p className="text-sm text-muted-foreground mb-1">Patient</p>
                  <div className="flex items-center">
                    <User className="h-4 w-4 mr-2 text-muted-foreground" />
                    <p className="font-medium">{patientName || "Patient"}</p>
                  </div>
                </div>
              </div>
            </CardContent>
            <CardFooter>
              <Button variant="destructive" className="w-full" onClick={handleMeetingClose}>
                End Consultation
              </Button>
            </CardFooter>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default JitsiMeetingRoom;

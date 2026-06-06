import React from "react";
import { CalendarClock, Sparkles } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

/**
 * Placeholder for the next-appointment / next-available-slot widget.
 * Replaces ads in the patient right drawer until scheduling is wired up.
 */
const PatientNextAppointmentPanel: React.FC = () => {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Up next</h2>
        <p className="text-sm text-muted-foreground">
          Appointments and available slots will appear here.
        </p>
      </div>

      <Card className="border-violet-200/60 bg-gradient-to-br from-violet-50 to-white">
        <CardContent className="flex flex-col items-center gap-3 p-6 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-violet-100 text-violet-600">
            <CalendarClock className="h-6 w-6" aria-hidden />
          </div>
          <div>
            <p className="font-medium text-slate-900">No upcoming appointment</p>
            <p className="mt-1 text-sm text-muted-foreground">
              When you book a consultation, your next visit shows here — along
              with the earliest slot your doctor has open.
            </p>
          </div>
          <div className="mt-1 flex items-center gap-1.5 rounded-full bg-violet-100/80 px-3 py-1 text-xs font-medium text-violet-700">
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            Smart slot finder coming soon
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default PatientNextAppointmentPanel;


import React from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2, User, Clock, CircleAlert } from "lucide-react";
import type { Teleconsultation } from "@/types/clinical";
import { useBookingDialog } from "./hooks/useBookingDialog";
import BookingDetailsForm from "./BookingDetailsForm";
import BookingTimeForm from "./BookingTimeForm";

interface TeleconsultationBookingDialogProps {
  isOpen: boolean;
  onClose: () => void;
  selectedDate?: Date;
  selectedTime?: string;
  doctorId: string;
  doctorDisplayName?: string;
  patients?: Array<{ id: string; name: string; email?: string }>;
  onBookingCreated?: (consultation?: Teleconsultation) => void;
  appointmentType?: "teleconsultation" | "in-person";
  isPatientSelfBooking?: boolean;
  /** Unified patient calendar: choose tele vs in-person in the dialog. */
  allowPatientChooseAppointmentType?: boolean;
}

const TeleconsultationBookingDialog = (props: TeleconsultationBookingDialogProps) => {
  const {
    title,
    setTitle,
    date,
    setDate,
    time,
    setTime,
    patientId,
    setPatientId,
    reason,
    setReason,
    duration,
    setDuration,
    reminder,
    setReminder,
    isSubmitting,
    activeTab,
    handleTabChange,
    handleSubmit,
    getAppointmentTypeTitle,
    patientAppointmentKind,
    setPatientAppointmentKind,
    effectiveAppointmentType,
  } = useBookingDialog(props);

  const noteTele =
    "A video conference link will be provided once the teleconsultation is confirmed.";
  const noteInPerson = "Please arrive 15 minutes before your scheduled appointment time.";

  return (
    <Dialog open={props.isOpen} onOpenChange={props.onClose}>
      <DialogContent className="max-w-md md:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-xl">{getAppointmentTypeTitle()}</DialogTitle>
        </DialogHeader>

        {props.isPatientSelfBooking && props.allowPatientChooseAppointmentType && (
          <div className="mt-2">
            <p className="text-sm text-muted-foreground mb-2">Consultation type</p>
            <Tabs
              value={patientAppointmentKind}
              onValueChange={(v) =>
                setPatientAppointmentKind(v as "teleconsultation" | "in-person")
              }
            >
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="teleconsultation">Teleconsultation</TabsTrigger>
                <TabsTrigger value="in-person">In-person visit</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <Tabs value={activeTab} onValueChange={handleTabChange}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="details">
                <div className="flex items-center">
                  <User className="mr-2 h-4 w-4" />
                  <span>Details</span>
                </div>
              </TabsTrigger>
              <TabsTrigger value="time">
                <div className="flex items-center">
                  <Clock className="mr-2 h-4 w-4" />
                  <span>Date & Time</span>
                </div>
              </TabsTrigger>
            </TabsList>

            <TabsContent value="details">
              <BookingDetailsForm
                title={title}
                setTitle={setTitle}
                patients={props.patients || []}
                patientId={patientId}
                setPatientId={setPatientId}
                reason={reason}
                setReason={setReason}
                duration={duration}
                setDuration={setDuration}
                appointmentType={effectiveAppointmentType}
                hidePatientSelection={props.isPatientSelfBooking === true}
              />
            </TabsContent>

            <TabsContent value="time">
              <BookingTimeForm
                date={date}
                setDate={setDate}
                time={time}
                setTime={setTime}
                reminder={reminder}
                setReminder={setReminder}
              />
            </TabsContent>
          </Tabs>

          <div className="flex items-start text-sm text-muted-foreground">
            <CircleAlert className="h-4 w-4 mr-2 mt-0.5" />
            <p>
              {effectiveAppointmentType === "teleconsultation" ? noteTele : noteInPerson}
            </p>
          </div>

          <div className="flex justify-end space-x-2 pt-4">
            <Button type="button" variant="outline" onClick={props.onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isSubmitting
                ? "Scheduling..."
                : props.isPatientSelfBooking
                  ? "Send request"
                  : "Schedule Appointment"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default TeleconsultationBookingDialog;

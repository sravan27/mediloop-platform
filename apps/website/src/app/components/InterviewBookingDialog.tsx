import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { Card } from "./ui/card";
import { Calendar, Clock, User, CheckCircle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useRecruitmentAPI } from "../hooks/useRecruitmentAPI";

interface InterviewBookingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  application: any;
  onBooked?: () => void;
}

export function InterviewBookingDialog({ 
  open, 
  onOpenChange, 
  application,
  onBooked 
}: InterviewBookingDialogProps) {
  const api = useRecruitmentAPI();
  const [loading, setLoading] = useState(false);
  const [bookingSlot, setBookingSlot] = useState(false);
  const [slots, setSlots] = useState<any[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<any>(null);
  const [interviewer, setInterviewer] = useState('');
  const [stage, setStage] = useState(1);

  useEffect(() => {
    let isMounted = true;
    
    if (open && application) {
      fetchAvailableSlots();
    }
    
    return () => {
      isMounted = false;
    };
  }, [open, application]);

  const fetchAvailableSlots = async () => {
    try {
      setLoading(true);
      const result = await api.getAvailableSlotsForApplication(application.id);
      setSlots(result.slots || []);
      setInterviewer(result.interviewer || 'Hiring Manager');
      setStage(result.stage || 1);
    } catch (error: any) {
      if (error.name === 'AbortError') {
        return;
      }
      console.error('Error fetching slots:', error);
      toast.error('Failed to load available slots');
    } finally {
      setLoading(false);
    }
  };

  const handleBookSlot = async () => {
    if (!selectedSlot) {
      toast.error('Please select a time slot');
      return;
    }

    try {
      setBookingSlot(true);
      await api.bookInterview(application.id, selectedSlot);
      toast.success('Interview booked successfully! Check your messages for details.');
      onBooked?.();
      onOpenChange(false);
    } catch (error) {
      console.error('Error booking interview:', error);
      toast.error('Failed to book interview');
    } finally {
      setBookingSlot(false);
    }
  };

  // Group slots by date
  const slotsByDate = slots.reduce((acc, slot) => {
    if (!acc[slot.date]) {
      acc[slot.date] = [];
    }
    acc[slot.date].push(slot);
    return acc;
  }, {} as Record<string, any[]>);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-2xl">Book Your Interview</DialogTitle>
          <DialogDescription>
            Select a convenient time slot for your interview with {interviewer}
          </DialogDescription>
        </DialogHeader>

        {/* Application Info */}
        <Card className="p-4 bg-gradient-to-br from-teal-50 to-blue-50 border-teal-200">
          <div className="flex items-start gap-4">
            <div className="flex-1">
              <h3 className="text-lg text-gray-900 mb-1">{application?.jobTitle}</h3>
              <div className="flex items-center gap-4 text-sm text-gray-600">
                <span className="flex items-center gap-1">
                  <User className="w-4 h-4" />
                  {interviewer}
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="w-4 h-4" />
                  Stage {stage} Interview
                </span>
              </div>
            </div>
            <Badge className="bg-teal-600 text-white">
              {application?.statusType}
            </Badge>
          </div>
        </Card>

        {/* Loading State */}
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-teal-600" />
          </div>
        ) : slots.length === 0 ? (
          <Card className="p-12 text-center bg-gray-50">
            <Calendar className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <h3 className="text-xl text-gray-900 mb-2">No Slots Available</h3>
            <p className="text-gray-600">
              No interview slots are currently available. Please check back later.
            </p>
          </Card>
        ) : (
          <div className="space-y-6">
            <div>
              <h4 className="text-sm text-gray-700 mb-3">
                Available Time Slots ({slots.length} available)
              </h4>
              
              {/* Slots by Date */}
              <div className="space-y-4 max-h-[400px] overflow-y-auto pr-2">
                {Object.entries(slotsByDate).map(([date, dateSlots]) => (
                  <div key={date}>
                    <p className="text-sm text-gray-900 mb-2 sticky top-0 bg-white py-1">
                      {dateSlots[0]?.displayDate}
                    </p>
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2">
                      {dateSlots.map((slot) => (
                        <Button
                          key={slot.dateTime}
                          variant={selectedSlot?.dateTime === slot.dateTime ? "default" : "outline"}
                          className={`h-auto py-3 ${
                            selectedSlot?.dateTime === slot.dateTime
                              ? "bg-teal-600 hover:bg-teal-700 text-white"
                              : "hover:border-teal-600 hover:text-teal-600"
                          }`}
                          onClick={() => setSelectedSlot(slot)}
                        >
                          <div className="flex flex-col items-center">
                            <Clock className="w-4 h-4 mb-1" />
                            <span className="text-xs">{slot.displayTime}</span>
                          </div>
                        </Button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Selected Slot Preview */}
            {selectedSlot && (
              <Card className="p-4 bg-green-50 border-green-200">
                <div className="flex items-center gap-2 text-green-800">
                  <CheckCircle className="w-5 h-5" />
                  <div>
                    <p className="text-sm">
                      <strong>Selected:</strong> {selectedSlot.displayDate} at {selectedSlot.displayTime}
                    </p>
                    <p className="text-xs text-green-700">
                      Duration: {selectedSlot.duration} minutes
                    </p>
                  </div>
                </div>
              </Card>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={bookingSlot}>
            Cancel
          </Button>
          <Button 
            onClick={handleBookSlot}
            className="bg-teal-600 hover:bg-teal-700 text-white"
            disabled={!selectedSlot || bookingSlot}
          >
            {bookingSlot ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Booking...
              </>
            ) : (
              'Confirm Booking'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

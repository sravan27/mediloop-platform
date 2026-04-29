import React, { useMemo } from "react";
import { Label } from "@/components/ui/label";
import { Calendar } from "@/components/ui/calendar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  TIME_OPTIONS,
  REMINDER_OPTIONS,
} from "./hooks/useBookingDialog";
import {
  isBefore,
  startOfDay,
  setHours,
  setMinutes,
  isSameDay,
} from "date-fns";
import { isBookingCellStillOpen } from "./calendar/bookingCellWindow";

interface BookingTimeFormProps {
  date: Date | undefined;
  setDate: (date: Date | undefined) => void;
  time: string | undefined;
  setTime: (time: string) => void;
  reminder: string;
  setReminder: (reminder: string) => void;
}

function combineDateAndTime(date: Date, timeStr: string): Date {
  const [h, m] = timeStr.split(":").map(Number);
  return setMinutes(setHours(date, h), m);
}

const BookingTimeForm = ({
  date,
  setDate,
  time,
  setTime,
  reminder,
  setReminder,
}: BookingTimeFormProps) => {
  const now = useMemo(() => new Date(), []);

  const timeOptionsFiltered = useMemo(() => {
    if (!date || !isSameDay(date, new Date())) {
      return TIME_OPTIONS;
    }
    return TIME_OPTIONS.filter(
      (opt) => isBookingCellStillOpen(combineDateAndTime(date, opt), now),
    );
  }, [date, now]);

  return (
    <div className="space-y-4 pt-4">
      <div className="space-y-2">
        <Label className="block">Date</Label>
        <Calendar
          mode="single"
          selected={date}
          onSelect={setDate}
          className="rounded-md border"
          disabled={(d) => isBefore(startOfDay(d), startOfDay(new Date()))}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="time">Time</Label>
        <Select value={time} onValueChange={setTime}>
          <SelectTrigger id="time">
            <SelectValue placeholder="Select a time" />
          </SelectTrigger>
          <SelectContent>
            {timeOptionsFiltered.map((timeOption) => (
              <SelectItem key={timeOption} value={timeOption}>
                {timeOption}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">
          Past time cells are hidden once their 15-minute window has ended.
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="reminder">Set Reminder</Label>
        <Select value={reminder} onValueChange={setReminder}>
          <SelectTrigger id="reminder">
            <SelectValue placeholder="Select reminder time" />
          </SelectTrigger>
          <SelectContent>
            {REMINDER_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
};

export default BookingTimeForm;

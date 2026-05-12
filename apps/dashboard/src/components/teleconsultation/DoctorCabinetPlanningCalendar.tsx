import React, { useCallback, useMemo, useState } from "react";
import { Calendar, dateFnsLocalizer, Views } from "react-big-calendar";
import type { View } from "react-big-calendar";
import "react-big-calendar/lib/css/react-big-calendar.css";
import {
  addDays,
  differenceInMinutes,
  endOfWeek,
  format,
  getDay,
  parse,
  startOfWeek,
} from "date-fns";
import { enUS } from "date-fns/locale";
import { Loader2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  fetchCabinetPlanningFeedApi,
  type CabinetPlanningFeedEvent,
} from "@/services/clinicalApi";

const locales = { "en-US": enUS };

const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek: (date: Date) => startOfWeek(date, { weekStartsOn: 1 }),
  getDay,
  locales,
});

type CalendarEvent = {
  title: string;
  start: Date;
  end: Date;
  resource: CabinetPlanningFeedEvent;
};

function formatDurationRange(start: Date, end: Date): string {
  const m = Math.max(0, differenceInMinutes(end, start));
  if (m <= 0) return "—";
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
}

function CabinetPlanningEvent({
  event,
}: {
  event: CalendarEvent;
}) {
  const r = event.resource;
  const kind =
    r.appointment_kind === "in-person" ? "In-person" : "Teleconsultation";
  return (
    <div className="rbc-event-content overflow-hidden px-0.5 py-0.5 text-[11px] leading-snug">
      <div className="font-semibold">{kind}</div>
      <div>{formatDurationRange(event.start, event.end)}</div>
      <div className="truncate opacity-95">{r.patient_name}</div>
    </div>
  );
}

const DoctorCabinetPlanningCalendar: React.FC = () => {
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [view, setView] = useState<View>(Views.WEEK);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const range = useMemo(() => {
    if (view === Views.DAY) {
      const d = new Date(currentDate);
      d.setHours(0, 0, 0, 0);
      const start = d;
      const end = addDays(d, 1);
      return { start, end };
    }
    if (view === Views.AGENDA) {
      const start = startOfWeek(currentDate, { weekStartsOn: 1 });
      const end = addDays(start, 21);
      return { start, end };
    }
    const start = startOfWeek(currentDate, { weekStartsOn: 1 });
    const end = endOfWeek(currentDate, { weekStartsOn: 1 });
    return { start, end };
  }, [currentDate, view]);

  const loadRange = useCallback(async (start: Date, end: Date) => {
    setLoading(true);
    setError(null);
    try {
      const rows = await fetchCabinetPlanningFeedApi(
        start.toISOString(),
        end.toISOString(),
      );
      setEvents(
        rows.map((r) => ({
          title: r.title,
          start: new Date(r.start),
          end: new Date(r.end),
          resource: r,
        })),
      );
    } catch (e) {
      setEvents([]);
      setError(e instanceof Error ? e.message : "Failed to load planning feed");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadRange(range.start, range.end);
  }, [loadRange, range.start, range.end]);

  const eventPropGetter = useCallback((ev: CalendarEvent) => {
    const st = ev.resource.status?.toLowerCase();
    const bg =
      st === "confirmed"
        ? "hsl(142 76% 36%)"
        : st === "pending"
        ? "hsl(38 92% 50%)"
        : "hsl(215 16% 47%)";
    return {
      style: {
        backgroundColor: bg,
        borderColor: bg,
        color: "#fff",
      },
    };
  }, []);

  return (
    <Card className="shadow-md">
      <CardHeader>
        <CardTitle>Cabinet planning</CardTitle>
        <CardDescription>
          Consultations in your active workspace (pending and confirmed). Choose week, day, or
          agenda view — data loads from the server for the visible range.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && (
          <Alert variant="destructive">
            <AlertTitle>Could not load feed</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {loading && events.length === 0 && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            Loading…
          </div>
        )}
        <div className="rbc-wrapper min-h-[560px] rounded-md border bg-card p-1">
          <Calendar
            culture="en-US"
            localizer={localizer}
            events={events}
            startAccessor="start"
            endAccessor="end"
            style={{ height: 560 }}
            view={view}
            views={[Views.WEEK, Views.DAY, Views.AGENDA]}
            date={currentDate}
            onNavigate={(d) => setCurrentDate(d)}
            onView={(v) => setView(v)}
            components={{ event: CabinetPlanningEvent }}
            eventPropGetter={eventPropGetter}
            scrollToTime={new Date(1970, 0, 1, 0, 0, 0)}
            min={new Date(1970, 0, 1, 0, 0, 0)}
            max={new Date(1970, 0, 1, 23, 59, 59)}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          Green: confirmed · Amber: pending. Requires an active professional workspace in the app
          header.
        </p>
      </CardContent>
    </Card>
  );
};

export default DoctorCabinetPlanningCalendar;

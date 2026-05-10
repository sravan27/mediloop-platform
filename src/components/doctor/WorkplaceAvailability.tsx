/**
 * Slice 9g — Workplace availability rewritten against the Neon
 * `/api/clinical/doctor-availability` API.
 *
 * Pre-9g this component talked to Supabase (`doctor_availability` table
 * filtered by `workplace_id`) and would crash at runtime against the
 * dead Supabase host. The Neon backend now accepts an optional
 * `tenant_id` filter on GET / PUT / bulk-replace so each workplace
 * keeps its own weekly schedule, and refuses (HTTP 409) if a slot
 * would overlap with one of the doctor's other workplaces — the same
 * cross-tenant guard wired in Slice 9c.
 *
 * UX notes:
 *   - The workplace dropdown picks which workplace this schedule
 *     applies to. Switching workplaces re-fetches the schedule.
 *   - "Save Schedule" calls bulk-replace scoped to the selected
 *     workplace. Other workplaces' rows are untouched.
 *   - A 409 from the backend renders an inline alert with the
 *     conflicting workplace name and time, so the doctor knows
 *     exactly where to fix things.
 */
import React, { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/hooks/auth/useAuth";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { toast } from "@/components/ui/use-toast";
import { fetchDoctorWorkplaces } from "@/services/workplaceService";
import {
  bulkReplaceDoctorAvailabilityApi,
  DoctorAvailabilityConflictError,
  fetchDoctorAvailabilityApi,
} from "@/services/clinicalApi";
import { Workplace } from "@/types/workplace";
import {
  AlertCircle,
  Clock,
  Loader2,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface AvailabilityRow {
  day_of_week: number;
  start_time: string;
  end_time: string;
  is_available: boolean;
}

const DAYS_OF_WEEK = [
  { value: 0, label: "Sunday" },
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
];

const DAY_LABEL = (dow: number): string =>
  DAYS_OF_WEEK.find((d) => d.value === dow)?.label ?? `Day ${dow}`;

const APPOINTMENT_TYPE = "teleconsultation";

const WorkplaceAvailability: React.FC = () => {
  const { user } = useAuth();
  const [workplaces, setWorkplaces] = useState<Workplace[]>([]);
  const [selectedTenantId, setSelectedTenantId] = useState<string>("");
  const [rows, setRows] = useState<AvailabilityRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [conflict, setConflict] = useState<{
    message: string;
    tenantName: string | null;
    dayLabel: string;
    startTime: string;
    endTime: string;
  } | null>(null);

  const loadAvailability = useCallback(
    async (doctorId: string, tenantId: string) => {
      try {
        const apiRows = await fetchDoctorAvailabilityApi(
          doctorId,
          APPOINTMENT_TYPE,
          tenantId,
        );
        setRows(
          apiRows.map((r) => ({
            day_of_week: r.day_of_week,
            start_time: r.start_time ?? "09:00",
            end_time: r.end_time ?? "17:00",
            is_available: r.is_available,
          })),
        );
      } catch (error) {
        console.error("[WorkplaceAvailability] load error:", error);
        toast({
          variant: "destructive",
          title: "Error",
          description: "Failed to load availability data",
        });
        setRows([]);
      }
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    const init = async () => {
      if (!user?.id) return;
      setIsLoading(true);
      try {
        const memberships = await fetchDoctorWorkplaces(user.id);
        if (cancelled) return;
        setWorkplaces(memberships);
        const primary = memberships.find((w) => w.is_primary) ?? memberships[0];
        if (primary) {
          setSelectedTenantId(primary.id);
          await loadAvailability(user.id, primary.id);
        } else {
          setSelectedTenantId("");
          setRows([]);
        }
      } catch (error) {
        console.error("[WorkplaceAvailability] init error:", error);
        toast({
          variant: "destructive",
          title: "Error",
          description: "Failed to load workplace data",
        });
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    void init();
    return () => {
      cancelled = true;
    };
  }, [user?.id, loadAvailability]);

  const handleWorkplaceChange = async (tenantId: string) => {
    setSelectedTenantId(tenantId);
    setConflict(null);
    if (user?.id) {
      await loadAvailability(user.id, tenantId);
    }
  };

  const addRow = () => {
    if (!selectedTenantId) return;
    setRows((prev) => [
      ...prev,
      {
        day_of_week: 1,
        start_time: "09:00",
        end_time: "17:00",
        is_available: true,
      },
    ]);
  };

  const removeRow = (index: number) => {
    setRows((prev) => prev.filter((_, i) => i !== index));
  };

  const updateRow = (
    index: number,
    field: keyof AvailabilityRow,
    value: string | number | boolean,
  ) => {
    setRows((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const saveSchedule = async () => {
    if (!user?.id || !selectedTenantId) return;
    setIsSaving(true);
    setConflict(null);
    try {
      await bulkReplaceDoctorAvailabilityApi({
        appointment_type: APPOINTMENT_TYPE,
        tenant_id: selectedTenantId,
        rows: rows.map((r) => ({
          day_of_week: r.day_of_week,
          is_available: r.is_available,
          start_time: r.start_time,
          end_time: r.end_time,
          additional_time_slots: null,
        })),
      });
      await loadAvailability(user.id, selectedTenantId);
      toast({
        title: "Success",
        description: "Availability schedule saved successfully",
      });
    } catch (error) {
      if (error instanceof DoctorAvailabilityConflictError) {
        setConflict({
          message: error.message,
          tenantName: error.conflict.tenantName,
          dayLabel: error.conflict.dayOfWeek != null
            ? DAY_LABEL(error.conflict.dayOfWeek)
            : "this day",
          startTime: error.conflict.startTime,
          endTime: error.conflict.endTime,
        });
        toast({
          variant: "destructive",
          title: "Conflict with another workplace",
          description: error.message,
        });
      } else {
        console.error("[WorkplaceAvailability] save error:", error);
        toast({
          variant: "destructive",
          title: "Error",
          description: "Failed to save availability schedule",
        });
      }
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Workplace Availability</CardTitle>
          <CardDescription>
            Set your availability schedule for each workplace
          </CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center p-6">
          <Loader2 className="h-6 w-6 animate-spin" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center">
          <Clock className="h-5 w-5 mr-2 text-primary" />
          <CardTitle>Workplace Availability</CardTitle>
        </div>
        <CardDescription>
          Set your availability schedule for each workplace. Each
          workplace keeps its own weekly schedule; we'll warn you if a
          slot overlaps with one of your other workplaces.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-6">
          <div className="space-y-2">
            <label className="text-sm font-medium">Select Workplace</label>
            <Select
              value={selectedTenantId}
              onValueChange={handleWorkplaceChange}
              disabled={workplaces.length === 0}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select a workplace" />
              </SelectTrigger>
              <SelectContent>
                {workplaces.map((w) => (
                  <SelectItem key={w.id} value={w.id}>
                    {w.name}
                    {w.is_primary && (
                      <Badge variant="secondary" className="ml-2">
                        Primary
                      </Badge>
                    )}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {workplaces.length === 0 && (
              <p className="text-sm text-muted-foreground">
                You don't belong to any workplace yet. Ask a clinic admin
                to invite you.
              </p>
            )}
          </div>

          {conflict && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Cross-workplace conflict</AlertTitle>
              <AlertDescription>
                {conflict.message}
                <br />
                Conflicts with{" "}
                <strong>{conflict.tenantName ?? "another workplace"}</strong>{" "}
                on <strong>{conflict.dayLabel}</strong> ({conflict.startTime}
                {" – "}
                {conflict.endTime}).
              </AlertDescription>
            </Alert>
          )}

          {selectedTenantId && (
            <>
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-medium">Availability Schedule</h3>
                  <Button
                    onClick={addRow}
                    size="sm"
                    variant="outline"
                    className="flex items-center gap-1"
                  >
                    <Plus className="h-4 w-4" />
                    Add Time Slot
                  </Button>
                </div>

                {rows.length > 0 ? (
                  <div className="space-y-3">
                    {rows.map((row, index) => (
                      <div
                        key={`${row.day_of_week}-${index}`}
                        className="grid grid-cols-[1fr,auto,auto,auto] gap-2 items-center p-3 border rounded-md"
                      >
                        <Select
                          value={String(row.day_of_week)}
                          onValueChange={(v) =>
                            updateRow(index, "day_of_week", parseInt(v, 10))
                          }
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select day" />
                          </SelectTrigger>
                          <SelectContent>
                            {DAYS_OF_WEEK.map((d) => (
                              <SelectItem
                                key={d.value}
                                value={String(d.value)}
                              >
                                {d.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>

                        <Input
                          type="time"
                          value={row.start_time}
                          onChange={(e) =>
                            updateRow(index, "start_time", e.target.value)
                          }
                          aria-label={`Start time row ${index + 1}`}
                        />
                        <Input
                          type="time"
                          value={row.end_time}
                          onChange={(e) =>
                            updateRow(index, "end_time", e.target.value)
                          }
                          aria-label={`End time row ${index + 1}`}
                        />

                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => removeRow(index)}
                          className="text-red-500 hover:text-red-700 hover:bg-red-50"
                          aria-label={`Remove time slot row ${index + 1}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No time slots yet. Click "Add Time Slot" to add one.
                  </p>
                )}
              </div>

              <div className="flex justify-end">
                <Button onClick={saveSchedule} disabled={isSaving}>
                  {isSaving ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Saving…
                    </>
                  ) : (
                    <>
                      <Save className="mr-2 h-4 w-4" />
                      Save Schedule
                    </>
                  )}
                </Button>
              </div>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

export default WorkplaceAvailability;

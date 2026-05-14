
import React, { useState } from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import {
  format,
  isSameDay,
  setHours,
  setMinutes,
  differenceInMinutes,
} from "date-fns";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import type { Teleconsultation } from "@/types/clinical";
import type { BankHoliday, DoctorAvailability } from "@/types/domain";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import TeleconsultationCalendarDetailsPanel from "@/components/teleconsultation/TeleconsultationCalendarDetailsDialog";
import type { CalendarSlot } from "./visibleHours";
import { isBookingCellStillOpen } from "./bookingCellWindow";
import { useTickingNow } from "@/hooks/useTickingNow";

function assignRef<T>(instanceRef: React.Ref<T> | undefined, node: T | null) {
  if (instanceRef == null) return;
  if (typeof instanceRef === "function") {
    instanceRef(node);
  } else {
    (instanceRef as React.MutableRefObject<T | null>).current = node;
  }
}

function RescheduleDroppableSlot({
  id,
  disabled,
  className,
  children,
}: {
  id: string;
  disabled: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled });
  return (
    <div
      ref={setNodeRef}
      data-dnd-slot-id={id}
      className={`${className ?? ""} ${
        isOver && !disabled ? "ring-2 ring-primary ring-inset" : ""
      }`}
    >
      {children}
    </div>
  );
}

type DraggableBusyBlockProps = {
  id: string;
  teleconsultation: Teleconsultation;
  className: string;
  style: React.CSSProperties;
  onActivate: () => void;
  children: React.ReactNode;
};

/**
 * Single surface for drag + click. Use `PopoverAnchor` (not `PopoverTrigger`) so Radix does not
 * attach trigger pointer handlers that block dnd-kit. Open state is controlled via `onActivate`.
 * Doctor `DndContext` uses `PointerSensor` distance activation (see `AvailabilityWeeklyCalendar`).
 */
const DraggableBusyBlock = React.forwardRef<HTMLDivElement, DraggableBusyBlockProps>(
  function DraggableBusyBlock(
    { id, teleconsultation, className, style, onActivate, children },
    ref,
  ) {
    const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
      id,
      data: { teleconsultation },
    });

    const setRootRef = (node: HTMLDivElement | null) => {
      setNodeRef(node);
      assignRef(ref, node);
    };

    const dragStyle: React.CSSProperties = {
      ...style,
      transform: transform ? CSS.Translate.toString(transform) : style.transform,
    };

    return (
      <div
        ref={setRootRef}
        className={`${className} text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 touch-none ${
          isDragging ? "cursor-grabbing opacity-80" : "cursor-grab"
        }`}
        style={dragStyle}
        data-testid={`draggable-busy-block-${teleconsultation.id}`}
        tabIndex={0}
        role="button"
        aria-label="Consultation — click for details, drag to reschedule"
        title="Click for details. Drag to a free green slot to propose a new time (move the pointer at least a few pixels)."
        onClick={(event) => {
          if ((event.target as HTMLElement).closest("button")) return;
          event.stopPropagation();
          onActivate();
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onActivate();
          }
        }}
        {...listeners}
        {...attributes}
      >
        {children}
      </div>
    );
  },
);
DraggableBusyBlock.displayName = "DraggableBusyBlock";

/** Structured labels on red busy cells (patient vs doctor/pharmacy calendars). */
export type BusyCellLabels =
  | { role: "patient"; viewerPatientId: string; doctorNameFallback?: string }
  | { role: "doctor" };

interface TimeSlotGridProps {
  weekDays: Date[];
  slots: CalendarSlot[];
  getDayAvailability: (dayOfWeek: number) => DoctorAvailability | undefined;
  isTimeSlotAvailable: (day: Date, hour: number, minute?: number) => boolean;
  getTeleconsultationAtTime: (day: Date, hour: number, minute?: number) => Teleconsultation | undefined;
  isBankHoliday: (date: Date) => BankHoliday | undefined;
  onTimeSlotClick: (day: Date, hour: number, minute: number) => void;
  showBookingControls: boolean;
  /** default: staff calendar. patient-kind: show tele vs in-person on busy cells (no names). */
  busyDisplay?: "default" | "patient-kind";
  /** When set, overrides `busyDisplay` for busy-cell content (modality, duration, counterpart name). */
  busyCellLabels?: BusyCellLabels;
  /** Block clicks on 15-minute cells that have already fully ended. */
  enforceMinimumBookingLead?: boolean;
  /** Patient reschedule: droppable 15-minute cells (requires parent `DndContext`). */
  rescheduleDnd?: {
    buildSlotId: (day: Date, hour: number, minute: number) => string;
    isDroppableSlot: (day: Date, hour: number, minute: number) => boolean;
    buildDragId?: (teleconsultation: Teleconsultation) => string;
    isBusyDraggable?: (teleconsultation: Teleconsultation) => boolean;
  };
  onJoinTeleconsultation?: (teleconsultation: Teleconsultation) => void;
  /** Consultation ids with a pending reschedule request (local UX hint). */
  pendingRescheduleIds?: ReadonlySet<string>;
}

function busyKindLabel(t: Teleconsultation): string {
  const kind = t.meta?.calendarKind;
  if (kind === "in-person") return "In-person";
  if (kind === "teleconsultation") return "Teleconsultation";
  const reason = (t.reason ?? "").trim();
  if (/^\[appointment:in-person\]/i.test(reason)) return "In-person";
  if (/^\[appointment:teleconsultation\]/i.test(reason)) return "Teleconsultation";
  if (/in.person|in-person/i.test(reason)) return "In-person";
  return "Teleconsultation";
}

function durationLabel(t: Teleconsultation): string {
  const m = Math.max(
    0,
    differenceInMinutes(new Date(t.end_time), new Date(t.start_time)),
  );
  if (m <= 0) return "—";
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
}

function isTeleconsultationKind(t: Teleconsultation): boolean {
  return busyKindLabel(t) === "Teleconsultation";
}

function canShowJoinButton(t: Teleconsultation, now: Date): boolean {
  if (!isTeleconsultationKind(t)) return false;
  const start = new Date(t.start_time);
  const end = new Date(t.end_time);
  if (end.getTime() <= now.getTime()) return false;
  if (!isSameDay(start, now)) return false;
  const s = String(t.status ?? "").toLowerCase();
  if (s === "confirmed") return true;
  if (s === "pending") {
    return now.getTime() >= start.getTime() && now.getTime() < end.getTime();
  }
  return false;
}

function isPastConsultation(t: Teleconsultation, now: Date): boolean {
  return new Date(t.end_time).getTime() <= now.getTime();
}

function slotTotalMinutes(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

function isConsultationStartCell(
  teleconsultation: Teleconsultation | undefined,
  day: Date,
  slot: CalendarSlot,
): boolean {
  if (!teleconsultation) return false;
  const start = new Date(teleconsultation.start_time);
  return (
    format(start, "yyyy-MM-dd") === format(day, "yyyy-MM-dd") &&
    slotTotalMinutes(start) === slot.totalMinutes
  );
}

function consultationRowSpan(
  teleconsultation: Teleconsultation,
  day: Date,
  slots: CalendarSlot[],
  slotIndex: number,
): number {
  const start = new Date(teleconsultation.start_time);
  const end = new Date(teleconsultation.end_time);
  const dayKey = format(day, "yyyy-MM-dd");
  const endMinutes =
    format(end, "yyyy-MM-dd") === dayKey ? slotTotalMinutes(end) : 24 * 60;
  const visibleStart = slots[slotIndex]?.totalMinutes ?? slotTotalMinutes(start);
  const spanMinutes = Math.max(15, endMinutes - visibleStart);
  const rawSpan = Math.ceil(spanMinutes / 15);
  return Math.max(1, Math.min(rawSpan, slots.length - slotIndex));
}

const TimeSlotGrid: React.FC<TimeSlotGridProps> = ({
  weekDays,
  slots,
  getDayAvailability,
  isTimeSlotAvailable,
  getTeleconsultationAtTime,
  isBankHoliday,
  onTimeSlotClick,
  showBookingControls,
  busyDisplay = "default",
  busyCellLabels,
  enforceMinimumBookingLead = false,
  rescheduleDnd,
  onJoinTeleconsultation,
  pendingRescheduleIds,
}) => {
  const now = useTickingNow();
  const [openPopoverId, setOpenPopoverId] = useState<string | null>(null);

  const renderBusyInner = (teleconsultation: Teleconsultation) => {
    const hasPendingReschedule = pendingRescheduleIds?.has(teleconsultation.id) ?? false;
    const pendingBadge = hasPendingReschedule
      ? (
        <Badge variant="secondary" className="w-fit text-[10px]">
          Reschedule pending
        </Badge>
      )
      : null;
    const joinButton =
      onJoinTeleconsultation && canShowJoinButton(teleconsultation, now) ? (
        <Button
          type="button"
          size="sm"
          variant="success"
          className="absolute right-1 top-1 z-[1] h-5 px-1.5 text-[10px]"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onJoinTeleconsultation(teleconsultation);
          }}
          onPointerDown={(event) => {
            event.stopPropagation();
          }}
        >
          Join
        </Button>
      ) : null;

    if (busyCellLabels?.role === "patient") {
      const masked = Boolean(teleconsultation.meta?.patientCalendarMask);
      const mine =
        !masked && teleconsultation.patient_id === busyCellLabels.viewerPatientId;
      if (!mine) {
        return (
          <div className="font-semibold text-center text-foreground/90">Busy</div>
        );
      }
      const doctorName =
        teleconsultation.doctor?.full_name?.trim() ||
        busyCellLabels.doctorNameFallback?.trim() ||
        "Doctor";
      return (
        <div className="space-y-0.5 pr-12 text-left leading-tight">
          {pendingBadge}
          <div className="font-semibold">{busyKindLabel(teleconsultation)}</div>
          <div>{durationLabel(teleconsultation)}</div>
          <div className="truncate text-muted-foreground">{doctorName}</div>
          {joinButton}
        </div>
      );
    }

    if (busyCellLabels?.role === "doctor") {
      const patientName = teleconsultation.patient?.full_name?.trim() || "Patient";
      return (
        <div className="space-y-0.5 pr-12 text-left leading-tight">
          {pendingBadge}
          <div className="font-semibold">{busyKindLabel(teleconsultation)}</div>
          <div>{durationLabel(teleconsultation)}</div>
          <div className="truncate text-muted-foreground">{patientName}</div>
          {joinButton}
        </div>
      );
    }

    if (busyDisplay === "patient-kind") {
      return (
        <div className="font-semibold text-center">
          {pendingBadge}
          {busyKindLabel(teleconsultation)}
        </div>
      );
    }

    return (
      <>
        {pendingBadge}
        <div className="font-semibold">
          {teleconsultation.reason || "Teleconsultation"}
        </div>
        <div>
          {format(new Date(teleconsultation.start_time), "HH:mm")} -{" "}
          {format(new Date(teleconsultation.end_time), "HH:mm")}
        </div>
        {joinButton}
      </>
    );
  };

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[600px]">
        <div className="grid grid-cols-8 border-b">
          <div className="p-2 font-medium text-center border-r"></div>
          {weekDays.map((day, index) => {
            const holiday = isBankHoliday(day);
            const isToday = isSameDay(day, new Date());

            return (
              <div
                key={`header-${index}`}
                className={`
                  p-2 text-center font-medium border-r
                  ${isToday ? "bg-blue-50" : ""}
                  ${holiday ? "bg-red-50" : ""}
                `}
              >
                <div>{format(day, "EEE")}</div>
                <div className="text-sm">{format(day, "MMM d")}</div>
                {holiday && (
                  <Badge variant="destructive" className="mt-1 text-xs">
                    {holiday.holiday_name}
                  </Badge>
                )}
              </div>
            );
          })}
        </div>

        {slots.map((slot, slotIndex) => (
          <div key={`slot-${slot.totalMinutes}`} className="grid grid-cols-8 border-b">
            <div
              className={`border-r p-1.5 text-center text-xs ${
                slot.minute === 0 ? "font-medium text-foreground" : "text-muted-foreground"
              }`}
            >
              {slot.label}
            </div>

            {weekDays.map((day, dayIndex) => {
              const isAvailable = isTimeSlotAvailable(day, slot.hour, slot.minute);
              const teleconsultation = getTeleconsultationAtTime(day, slot.hour, slot.minute);
              const isPastBusy = teleconsultation
                ? isPastConsultation(teleconsultation, now)
                : false;
              const isBusyStart = isConsultationStartCell(teleconsultation, day, slot);
              const busySpan = teleconsultation && isBusyStart
                ? consultationRowSpan(teleconsultation, day, slots, slotIndex)
                : 1;
              const holiday = isBankHoliday(day);
              const cellHourStart = setMinutes(setHours(new Date(day), slot.hour), slot.minute);
              const tooCloseToBook =
                enforceMinimumBookingLead && !isBookingCellStillOpen(cellHourStart, now);

              const canClick =
                isAvailable &&
                !teleconsultation &&
                !holiday &&
                showBookingControls &&
                !tooCloseToBook;

              const slotId = rescheduleDnd?.buildSlotId(day, slot.hour, slot.minute);
              const dropEnabled =
                !!rescheduleDnd &&
                !!slotId &&
                rescheduleDnd.isDroppableSlot(day, slot.hour, slot.minute);

              const cellClass = `
                    border-r h-14 relative p-1
                    ${holiday ? "bg-gray-50" : isAvailable ? "bg-green-100" : "bg-gray-50"}
                    ${teleconsultation ? (isPastBusy ? "bg-slate-100" : "bg-red-100") : ""}
                    ${canClick ? "cursor-pointer hover:bg-green-200" : ""}
                    ${tooCloseToBook && isAvailable && !teleconsultation && !holiday ? "opacity-60" : ""}
                  `;

              const cellInner = (
                <>
                  {teleconsultation && isBusyStart && (
                    (() => {
                      const busyClassName =
                        `absolute inset-x-1 top-1 z-10 overflow-hidden rounded p-1.5 text-xs text-foreground shadow-sm ${
                          isPastBusy ? "bg-slate-200/95" : "bg-red-200/95"
                        }`;
                      const busyStyle = {
                        height: `calc(${busySpan} * 3.5rem + ${Math.max(0, busySpan - 1)}px - 0.5rem)`,
                      };
                      const content = renderBusyInner(teleconsultation);
                      const dragId = rescheduleDnd?.buildDragId?.(teleconsultation);
                      const canDragBusy =
                        Boolean(dragId) &&
                        Boolean(rescheduleDnd?.isBusyDraggable?.(teleconsultation));

                      if (dragId && canDragBusy) {
                        return (
                          <Popover
                            modal={false}
                            open={openPopoverId === teleconsultation.id}
                            onOpenChange={(next) =>
                              setOpenPopoverId(next ? teleconsultation.id : null)}
                          >
                            <PopoverAnchor asChild>
                              <DraggableBusyBlock
                                id={dragId}
                                teleconsultation={teleconsultation}
                                className={busyClassName}
                                style={busyStyle}
                                onActivate={() => setOpenPopoverId(teleconsultation.id)}
                              >
                                {content}
                              </DraggableBusyBlock>
                            </PopoverAnchor>
                            <PopoverContent
                              data-testid={`teleconsultation-calendar-details-${teleconsultation.id}`}
                              side="right"
                              align="start"
                              sideOffset={8}
                              collisionPadding={8}
                              className="w-auto p-3"
                            >
                              <PopoverPrimitive.Arrow className="fill-popover stroke-border" />
                              <TeleconsultationCalendarDetailsPanel
                                consultation={teleconsultation}
                                onJoinTeleconsultation={onJoinTeleconsultation}
                              />
                            </PopoverContent>
                          </Popover>
                        );
                      }

                      return (
                        <Popover
                          open={openPopoverId === teleconsultation.id}
                          onOpenChange={(next) =>
                            setOpenPopoverId(next ? teleconsultation.id : null)}
                        >
                          <PopoverTrigger asChild>
                            <div
                              className={busyClassName}
                              data-testid={`busy-block-${teleconsultation.id}`}
                              style={busyStyle}
                              role="button"
                              tabIndex={0}
                              onClick={() => setOpenPopoverId(teleconsultation.id)}
                              onKeyDown={(event) => {
                                if (event.key === "Enter" || event.key === " ") {
                                  event.preventDefault();
                                  setOpenPopoverId(teleconsultation.id);
                                }
                              }}
                            >
                              {content}
                            </div>
                          </PopoverTrigger>
                          <PopoverContent
                            data-testid={`teleconsultation-calendar-details-${teleconsultation.id}`}
                            side="right"
                            align="start"
                            sideOffset={8}
                            collisionPadding={8}
                            className="w-auto p-3"
                          >
                            <PopoverPrimitive.Arrow className="fill-popover stroke-border" />
                            <TeleconsultationCalendarDetailsPanel
                              consultation={teleconsultation}
                              onJoinTeleconsultation={onJoinTeleconsultation}
                            />
                          </PopoverContent>
                        </Popover>
                      );
                    })()
                  )}
                </>
              );

              if (rescheduleDnd && slotId) {
                return (
                  <RescheduleDroppableSlot
                    key={`cell-${dayIndex}-${slot.totalMinutes}`}
                    id={slotId}
                    disabled={!dropEnabled}
                    className={cellClass}
                  >
                    <div
                      className="h-full"
                      onClick={() => {
                        if (canClick) {
                          onTimeSlotClick(day, slot.hour, slot.minute);
                        }
                      }}
                    >
                      {cellInner}
                    </div>
                  </RescheduleDroppableSlot>
                );
              }

              return (
                <div
                  key={`cell-${dayIndex}-${slot.totalMinutes}`}
                  className={cellClass}
                  aria-label={`Time slot ${format(day, "yyyy-MM-dd")} ${slot.label}`}
                  aria-disabled={!canClick}
                  onClick={() => {
                    if (canClick) {
                      onTimeSlotClick(day, slot.hour, slot.minute);
                    }
                  }}
                >
                  {cellInner}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
};

export default TimeSlotGrid;

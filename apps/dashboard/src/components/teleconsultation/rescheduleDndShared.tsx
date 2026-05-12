import { useDraggable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";

export const RESCHEDULE_DRAG_ID = "reschedule-appointment-drag";
export const CALENDAR_RESCHEDULE_DRAG_ID_PREFIX = "calendar-reschedule-appointment";

export function buildCalendarRescheduleDragId(teleconsultationId: string): string {
  return `${CALENDAR_RESCHEDULE_DRAG_ID_PREFIX}-${teleconsultationId}`;
}

export type RescheduleRequesterRole = "patient" | "doctor";

export function parseRescheduleSlotId(
  overId: string,
): { dayYmd: string; hour: number; minute: number } | null {
  const m = overId.match(/^reschedule-slot-(\d{4}-\d{2}-\d{2})-(\d{1,2})(?:-(\d{1,2}))?$/);
  if (!m) return null;
  return {
    dayYmd: m[1]!,
    hour: parseInt(m[2]!, 10),
    minute: parseInt(m[3] ?? "0", 10),
  };
}

export function RescheduleDragHandle({
  disabled,
  requesterRole,
}: {
  disabled: boolean;
  requesterRole: RescheduleRequesterRole;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({
      id: RESCHEDULE_DRAG_ID,
      disabled,
    });
  const style = transform
    ? { transform: CSS.Translate.toString(transform) }
    : undefined;

  const copy =
    requesterRole === "doctor"
      ? "Drag this block onto a free green time below. The visit length stays the same; your patient will approve or decline the new time."
      : "Drag this block onto a free green time in the calendar below. Your visit length stays the same; your doctor will confirm the new time.";

  return (
    <button
      type="button"
      ref={setNodeRef}
      style={style}
      disabled={disabled}
      className={`rounded-md border border-dashed border-primary/60 bg-primary/5 px-4 py-3 text-left text-sm font-medium text-foreground shadow-sm transition hover:bg-primary/10 ${
        disabled ? "cursor-not-allowed opacity-50" : "cursor-grab active:cursor-grabbing"
      } ${isDragging ? "opacity-70" : ""}`}
      {...listeners}
      {...attributes}
    >
      {copy}
    </button>
  );
}

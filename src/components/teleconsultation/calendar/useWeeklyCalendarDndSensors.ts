import { MouseSensor, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { WEEKLY_CALENDAR_DRAG_ACTIVATION_CONSTRAINT } from "./calendarDndActivation";

/**
 * Mouse + pointer sensors: some Windows trackpads / browsers deliver mouse events more reliably
 * than pointer events for @dnd-kit; touch still works via PointerSensor.
 */
export function useWeeklyCalendarDndSensors() {
  return useSensors(
    useSensor(MouseSensor, { activationConstraint: WEEKLY_CALENDAR_DRAG_ACTIVATION_CONSTRAINT }),
    useSensor(PointerSensor, { activationConstraint: WEEKLY_CALENDAR_DRAG_ACTIVATION_CONSTRAINT }),
  );
}

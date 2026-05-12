/**
 * Pointer activation for weekly-calendar reschedule drags (doctor busy blocks + patient handle).
 *
 * Do **not** switch the doctor path to delay-only `{ delay, tolerance }`: small movements before the
 * delay elapses cancel activation in @dnd-kit’s PointerSensor, which feels like “drag never works”.
 * Distance activation still allows a clean click for the details popover when the pointer barely moves.
 */
export const WEEKLY_CALENDAR_DRAG_ACTIVATION_CONSTRAINT = { distance: 8 } as const;

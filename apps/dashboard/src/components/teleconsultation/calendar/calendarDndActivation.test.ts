import { describe, expect, it } from "vitest";
import { WEEKLY_CALENDAR_DRAG_ACTIVATION_CONSTRAINT } from "./calendarDndActivation";

describe("WEEKLY_CALENDAR_DRAG_ACTIVATION_CONSTRAINT", () => {
  it("uses distance activation so pointer jitter cannot cancel doctor busy-block drags", () => {
    expect(WEEKLY_CALENDAR_DRAG_ACTIVATION_CONSTRAINT).toEqual({ distance: 8 });
    expect(WEEKLY_CALENDAR_DRAG_ACTIVATION_CONSTRAINT).not.toHaveProperty("delay");
    expect(WEEKLY_CALENDAR_DRAG_ACTIVATION_CONSTRAINT).not.toHaveProperty("tolerance");
  });
});

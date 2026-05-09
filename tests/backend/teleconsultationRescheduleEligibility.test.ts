import {
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  canRequesterRescheduleAtTime,
  consultationStatusAllowsNewRescheduleRequest,
} from "../../backend/modules/clinical/services/teleconsultationRescheduleEligibility.ts";

Deno.test("doctor can reschedule an in-progress consultation", () => {
  assertEquals(
    canRequesterRescheduleAtTime({
      requesterRole: "doctor",
      startsAt: new Date("2035-01-01T10:00:00.000Z"),
      endsAt: new Date("2035-01-01T10:45:00.000Z"),
      now: new Date("2035-01-01T10:20:00.000Z"),
    }),
    true,
  );
});

Deno.test("doctor can reschedule before start when outside the cutoff window", () => {
  assertEquals(
    canRequesterRescheduleAtTime({
      requesterRole: "doctor",
      startsAt: new Date("2035-01-01T10:00:00.000Z"),
      endsAt: new Date("2035-01-01T10:45:00.000Z"),
      now: new Date("2035-01-01T08:59:59.000Z"),
    }),
    true,
  );
});

Deno.test("doctor still respects the cutoff before the consultation starts", () => {
  assertEquals(
    canRequesterRescheduleAtTime({
      requesterRole: "doctor",
      startsAt: new Date("2035-01-01T10:00:00.000Z"),
      endsAt: new Date("2035-01-01T10:45:00.000Z"),
      now: new Date("2035-01-01T09:30:00.000Z"),
    }),
    false,
  );
});

Deno.test("doctor cannot reschedule after the consultation has ended", () => {
  assertEquals(
    canRequesterRescheduleAtTime({
      requesterRole: "doctor",
      startsAt: new Date("2035-01-01T10:00:00.000Z"),
      endsAt: new Date("2035-01-01T10:45:00.000Z"),
      now: new Date("2035-01-01T10:45:00.000Z"),
    }),
    false,
  );
});

Deno.test("patient cannot reschedule after the consultation has started", () => {
  assertEquals(
    canRequesterRescheduleAtTime({
      requesterRole: "patient",
      startsAt: new Date("2035-01-01T10:00:00.000Z"),
      endsAt: new Date("2035-01-01T10:45:00.000Z"),
      now: new Date("2035-01-01T10:20:00.000Z"),
    }),
    false,
  );
});

Deno.test("completed status still allows new reschedule request before scheduled end", () => {
  const end = new Date("2035-01-01T14:30:00.000Z");
  assertEquals(
    consultationStatusAllowsNewRescheduleRequest(
      "completed",
      end,
      new Date("2035-01-01T14:22:00.000Z"),
    ),
    true,
  );
});

Deno.test("completed status disallows new reschedule request at or after scheduled end", () => {
  const end = new Date("2035-01-01T14:30:00.000Z");
  assertEquals(
    consultationStatusAllowsNewRescheduleRequest(
      "completed",
      end,
      new Date("2035-01-01T14:30:00.000Z"),
    ),
    false,
  );
});

import {
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { consultationBookingLeadTimeError } from "../../backend/modules/clinical/services/teleconsultationBookingLeadTime.ts";

Deno.test("booking lead time accepts the current 15-minute cell", () => {
  const start = new Date("2035-01-01T00:30:00.000Z");
  const now = new Date("2035-01-01T00:35:00.000Z");

  assertEquals(consultationBookingLeadTimeError(start, now), null);
});

Deno.test("booking lead time rejects a cell once its 15-minute window has ended", () => {
  const start = new Date("2035-01-01T00:30:00.000Z");
  const now = new Date("2035-01-01T00:45:00.000Z");

  assertEquals(
    consultationBookingLeadTimeError(start, now),
    "selected time cell has already ended",
  );
});

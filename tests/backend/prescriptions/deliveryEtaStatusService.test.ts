import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  computeEtaVsPromisedStatus,
  formatEtaLabel,
} from "../../../backend/modules/prescriptions/services/deliveryEtaStatusService.ts";

Deno.test("computeEtaVsPromisedStatus on_track", () => {
  const promised = new Date("2026-05-19T14:00:00.000Z").toISOString();
  const eta = new Date("2026-05-19T13:00:00.000Z").toISOString();
  assertEquals(
    computeEtaVsPromisedStatus({ estimatedArrivalAt: eta, promisedBy: promised }),
    "on_track",
  );
});

Deno.test("computeEtaVsPromisedStatus at_risk", () => {
  const promised = new Date("2026-05-19T14:00:00.000Z").toISOString();
  const eta = new Date("2026-05-19T13:50:00.000Z").toISOString();
  assertEquals(
    computeEtaVsPromisedStatus({ estimatedArrivalAt: eta, promisedBy: promised }),
    "at_risk",
  );
});

Deno.test("computeEtaVsPromisedStatus breached", () => {
  const promised = new Date("2026-05-19T14:00:00.000Z").toISOString();
  const eta = new Date("2026-05-19T14:30:00.000Z").toISOString();
  assertEquals(
    computeEtaVsPromisedStatus({ estimatedArrivalAt: eta, promisedBy: promised }),
    "breached",
  );
});

Deno.test("computeEtaVsPromisedStatus unavailable without promisedBy", () => {
  assertEquals(
    computeEtaVsPromisedStatus({
      estimatedArrivalAt: new Date().toISOString(),
      promisedBy: null,
    }),
    "unavailable",
  );
});

Deno.test("formatEtaLabel", () => {
  assertEquals(formatEtaLabel(18 * 60, "estimated"), "Courier arriving in approximately 18 minutes");
  assertEquals(formatEtaLabel(null, "unavailable"), "ETA not available yet");
});

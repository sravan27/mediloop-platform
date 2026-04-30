import { describe, expect, it } from "vitest";
import {
  appointmentKindLabel,
  parseConsultationReason,
} from "./consultationReasonDisplay";

describe("parseConsultationReason", () => {
  it("parses patient booking shape", () => {
    const r = parseConsultationReason(
      "[appointment:in-person] Back pain\n\nHey Doctor I need help.\n\n— 30 min · reminder: Don't remind me",
    );
    expect(r.isStructured).toBe(true);
    expect(r.kind).toBe("in-person");
    expect(r.title).toBe("Back pain");
    expect(r.detail).toBe("Hey Doctor I need help.");
    expect(r.metaLine).toBe("30 min · reminder: Don't remind me");
  });

  it("labels kinds", () => {
    expect(appointmentKindLabel("in-person")).toBe("In-person visit");
    expect(appointmentKindLabel("teleconsultation")).toBe("Teleconsultation");
    expect(appointmentKindLabel(null)).toBe("Consultation");
  });
});

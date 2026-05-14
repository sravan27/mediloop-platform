/* @vitest-environment jsdom */
/**
 * Frontend PR 3 — render guard for the adherence-risk badge.
 *
 *   - Each known level renders the audited label from
 *     `ADHERENCE_RISK_COPY` (no inline strings).
 *   - Unknown values fall back to the `unscored` entry.
 *   - The rendered DOM exposes `data-adherence-level` for analytics +
 *     e2e selectors.
 *   - Most importantly: no banned terminology ever appears in the
 *     rendered DOM, regardless of which level the badge gets.
 */
import React from "react";
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";

import { AdherenceRiskBadge } from "./AdherenceRiskBadge";
import {
  ADHERENCE_RISK_COPY,
  BANNED_TERMS,
} from "@/lib/adherence/adherenceCopy";

describe("AdherenceRiskBadge", () => {
  const levels = ["green", "orange", "red", "unscored"] as const;

  for (const lvl of levels) {
    it(`renders the audited label for level=${lvl}`, () => {
      const { container } = render(<AdherenceRiskBadge level={lvl} />);
      expect(container.textContent).toContain(ADHERENCE_RISK_COPY[lvl].label);
      expect(
        container.querySelector(`[data-adherence-level='${lvl}']`),
      ).not.toBeNull();
    });
  }

  it("unknown level falls back to `unscored` copy", () => {
    const { container } = render(
      <AdherenceRiskBadge level={"future_value_x" as never} />,
    );
    expect(container.textContent).toContain(
      ADHERENCE_RISK_COPY.unscored.label,
    );
  });

  it("never renders a banned term across any level", () => {
    for (const lvl of [...levels, "future_value_x"]) {
      const { container } = render(
        <AdherenceRiskBadge level={lvl as never} />,
      );
      const haystack = container.textContent?.toLowerCase() ?? "";
      for (const term of BANNED_TERMS) {
        expect(haystack.includes(term.toLowerCase())).toBe(false);
      }
    }
  });
});

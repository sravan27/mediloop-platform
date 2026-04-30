export type ConsultationAppointmentKind = "teleconsultation" | "in-person";

export interface ParsedConsultationReason {
  /** Matches `[appointment:…]` from booking flows. */
  isStructured: boolean;
  kind: ConsultationAppointmentKind | null;
  /** Short subject shown on the card. */
  title: string;
  /** Longer message body (may be empty for legacy rows). */
  detail: string;
  /** Trailing line like `30 min · reminder: …` when present. */
  metaLine: string | null;
}

export function appointmentKindLabel(
  kind: ConsultationAppointmentKind | null,
): string {
  if (kind === "in-person") return "In-person visit";
  if (kind === "teleconsultation") return "Teleconsultation";
  return "Consultation";
}

/**
 * Parses `reason` from patient booking / doctor scheduling (`[appointment:kind] title\n\ndetail\n\n— meta`).
 * Falls back gracefully for older or free-form reasons.
 */
export function parseConsultationReason(
  reason?: string | null,
): ParsedConsultationReason {
  const raw = (reason ?? "").trim();
  if (!raw) {
    return {
      isStructured: false,
      kind: null,
      title: "Consultation",
      detail: "",
      metaLine: null,
    };
  }

  const prefixMatch = raw.match(/^\[appointment:(teleconsultation|in-person)\]\s*/i);
  if (!prefixMatch) {
    const firstLine = raw.split(/\n/)[0]?.trim() || raw;
    const title =
      firstLine.length > 72 ? `${firstLine.slice(0, 72).trim()}…` : firstLine;
    return {
      isStructured: false,
      kind: null,
      title: title || "Consultation",
      detail: raw,
      metaLine: null,
    };
  }

  const kind: ConsultationAppointmentKind =
    prefixMatch[1].toLowerCase() === "in-person" ? "in-person" : "teleconsultation";
  let body = raw.slice(prefixMatch[0].length).trim();

  const metaSep = "\n\n— ";
  let metaLine: string | null = null;
  const metaIdx = body.lastIndexOf(metaSep);
  if (metaIdx !== -1) {
    metaLine = body.slice(metaIdx + metaSep.length).trim();
    body = body.slice(0, metaIdx).trim();
  }

  const splitIdx = body.indexOf("\n\n");
  const title = (
    splitIdx === -1 ? body : body.slice(0, splitIdx)
  ).trim() || "Consultation";
  const detail = splitIdx === -1 ? "" : body.slice(splitIdx + 2).trim();

  return {
    isStructured: true,
    kind,
    title,
    detail,
    metaLine,
  };
}

/**
 * Resolves tele vs in-person from `reason` when the structured `[appointment:…]` prefix is missing
 * (legacy rows) or for UI that needs a non-null kind. Matches booking flows in TeleconsultationList.
 */
export function appointmentKindFromReason(
  reason?: string | null,
): ConsultationAppointmentKind {
  const r = (reason ?? "").trim();
  const m = r.match(/^\[appointment:(teleconsultation|in-person)\]\s*/i);
  if (m) {
    return m[1]?.toLowerCase() === "in-person" ? "in-person" : "teleconsultation";
  }
  return /in.person|in-person/i.test(r) ? "in-person" : "teleconsultation";
}

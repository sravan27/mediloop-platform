/** Matches `SETTINGS_TAB_KEY` / professional tab in `SettingsView`. */
const SETTINGS_TAB_QUERY = "settingsTab";
const PROFESSIONAL_TAB = "professional";

export type CreatePrescriptionLocationState = {
  /** Dashboard URL the user came from (pathname + search), for preserving `/dashboard` vs `/doctor/doctor-dashboard`. */
  settingsReturnBase?: string;
};

/** Settings + stamp/signature live on `/dashboard` (`DashboardRouter` → `SettingsView`). */
const DASHBOARD_SETTINGS_PROFESSIONAL = `/dashboard?section=settings&${SETTINGS_TAB_QUERY}=${PROFESSIONAL_TAB}`;

/** DOM ids on `ProfessionalVerificationSettings` sections (deep links from Profile, etc.). */
export const PROFESSIONAL_SETTINGS_SECTION_IDS = {
  stampSignature: "professional-stamp-signature",
  qualifications: "professional-qualifications",
} as const;

/**
 * Full path to Settings → Professional settings, optionally scrolled to a section via hash.
 * Use with a real `<a href>` so the browser applies the fragment after navigation.
 */
export function buildProfessionalSettingsHref(
  returnBasePathWithQuery: string | null | undefined,
  sectionId: (typeof PROFESSIONAL_SETTINGS_SECTION_IDS)[keyof typeof PROFESSIONAL_SETTINGS_SECTION_IDS],
): string {
  const base = resolveProfessionalStampSettingsPath(null, returnBasePathWithQuery ?? null);
  return `${base}#${sectionId}`;
}

/**
 * Target path for stamp & signature (Settings → Professional settings).
 *
 * Note: `/doctor/doctor-dashboard` is the Figma “home” shell only — it does not honor
 * `section=settings`. Always route professional settings through `/dashboard`.
 */
export function resolveProfessionalStampSettingsPath(
  _userRole: string | null | undefined,
  returnBasePathWithQuery?: string | null,
): string {
  const mergeOntoDashboard = (base: string): string | null => {
    try {
      const u = new URL(base, window.location.origin);

      if (u.pathname === "/dashboard") {
        u.searchParams.set("section", "settings");
        u.searchParams.set(SETTINGS_TAB_QUERY, PROFESSIONAL_TAB);
        const qs = u.searchParams.toString();
        return qs ? `${u.pathname}?${qs}` : `${u.pathname}`;
      }

      // Prescriptions opened from the new doctor home: same layout path, no section router.
      if (u.pathname === "/doctor/doctor-dashboard") {
        const next = new URL("/dashboard", window.location.origin);
        next.searchParams.set("section", "settings");
        next.searchParams.set(SETTINGS_TAB_QUERY, PROFESSIONAL_TAB);
        const mode = u.searchParams.get("mode");
        if (mode) next.searchParams.set("mode", mode);
        return `${next.pathname}?${next.searchParams.toString()}`;
      }

      return null;
    } catch {
      return null;
    }
  };

  if (returnBasePathWithQuery?.startsWith("/")) {
    const merged = mergeOntoDashboard(returnBasePathWithQuery);
    if (merged) return merged;
  }

  return DASHBOARD_SETTINGS_PROFESSIONAL;
}

/** Display label for `profiles.role` / auth role strings (snake_case from DB). */
export function formatUserRoleLabel(role: string | null | undefined): string {
  const raw = (role ?? "").trim();
  if (!raw) return "User";
  const key = raw.toLowerCase().replace(/\s+/g, "_");
  const known: Record<string, string> = {
    patient: "Patient",
    user: "User",
    doctor: "Doctor",
    cabinet_owner: "Cabinet Owner",
    /** @deprecated use cabinet_owner in DB */
    doctor_owner: "Cabinet Owner",
    pharmacist: "Pharmacist",
    pharmacy_owner: "Pharmacy Owner",
    superadmin: "Super Admin",
    admin: "Admin",
  };
  if (known[key]) return known[key];
  return raw
    .split(/[\s_]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

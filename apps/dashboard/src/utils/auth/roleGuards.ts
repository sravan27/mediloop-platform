function expandRole(role: string): string[] {
  const r = role.toLowerCase();
  switch (r) {
    case "doctor":
      return ["doctor", "cabinet_owner", "doctor_owner"];
    case "cabinet_owner":
    case "doctor_owner":
      return ["doctor", "cabinet_owner", "doctor_owner"];
    case "pharmacist":
      return ["pharmacist", "pharmacy_owner"];
    case "pharmacy_owner":
      return ["pharmacist", "pharmacy_owner"];
    default:
      return [r];
  }
}

/** True when `actualRole` satisfies at least one of the allowed role groups. */
export function roleIsAllowed(
  actualRole: string | null | undefined,
  allowedRoles: string[],
): boolean {
  if (!actualRole) return false;
  const actual = actualRole.toLowerCase();
  return allowedRoles.some((allowed) => expandRole(allowed).includes(actual));
}

/** True when any active membership role satisfies the allowed role groups. */
export function roleIsAllowedViaMemberships(
  memberships: { role: string; is_active: boolean; status: string }[],
  allowedRoles: string[],
): boolean {
  return memberships.some(
    (m) =>
      m.is_active &&
      m.status === "active" &&
      roleIsAllowed(m.role, allowedRoles),
  );
}

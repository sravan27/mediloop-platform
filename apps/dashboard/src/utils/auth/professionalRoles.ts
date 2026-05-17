/** Roles that use the doctor/cabinet dashboard, routing, and sidebar. */
const DOCTOR_LIKE = new Set([
  "doctor",
  "cabinet_owner",
  "doctor_owner", // legacy
]);

/** Roles that use the pharmacy dashboard, routing, and sidebar. */
const PHARMACIST_LIKE = new Set([
  "pharmacist",
  "pharmacy_owner",
]);

/** B2B wholesaler supplier workspace roles (Track A portal). */
const SUPPLIER_LIKE = new Set(["supplier_admin", "supplier_staff"]);

export const SUPPLIER_PORTAL_ROLES = [
  "supplier_admin",
  "supplier_staff",
] as const;

export function isDoctorLikeRole(role: string | null | undefined): boolean {
  if (!role) return false;
  return DOCTOR_LIKE.has(role.toLowerCase());
}

export function isPharmacistLikeRole(role: string | null | undefined): boolean {
  if (!role) return false;
  return PHARMACIST_LIKE.has(role.toLowerCase());
}

export function isSupplierLikeRole(role: string | null | undefined): boolean {
  if (!role) return false;
  return SUPPLIER_LIKE.has(role.toLowerCase());
}

/** Routes that use the main authenticated shell (`ProtectedRoute` around `/dashboard`, etc.). */
export const DASHBOARD_SHELL_ROLES = [
  "patient",
  "doctor",
  "cabinet_owner",
  "doctor_owner",
  "pharmacist",
  "pharmacy_owner",
  "superadmin",
] as const;

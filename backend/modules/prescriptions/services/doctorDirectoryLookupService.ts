import { postgresService } from "../../../shared/services/postgresService.ts";

export type DoctorDirectoryMatch = {
  id: string;
  fullName: string;
  email: string;
  city: string | null;
  address: string | null;
  postalCode: string | null;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function mapDoctorRow(row: Record<string, unknown>): DoctorDirectoryMatch {
  return {
    id: String(row.id),
    fullName: String(row.full_name ?? ""),
    email: String(row.email ?? ""),
    city: row.city ? String(row.city) : null,
    address: row.address ? String(row.address) : null,
    postalCode: row.postal_code ? String(row.postal_code) : null,
  };
}

export const doctorDirectoryLookupService = {
  assertValidEmail(email: string): void {
    const normalized = normalizeEmail(email);
    if (!EMAIL_RE.test(normalized)) {
      throw new Error("Invalid email address");
    }
  },

  async lookupByEmail(email: string): Promise<DoctorDirectoryMatch | null> {
    const normalized = normalizeEmail(email);
    this.assertValidEmail(normalized);

    try {
      const result = await postgresService.query(
        `SELECT u.id::text AS id,
                u.full_name,
                u.email,
                dm.city,
                dm.address,
                dm.postal_code
           FROM auth.users u
           LEFT JOIN public.doctor_metadata dm ON dm.doctor_id = u.id
          WHERE LOWER(TRIM(COALESCE(u.role::text, ''))) = 'doctor'
            AND COALESCE(u.status::text, 'active') <> 'deleted'
            AND LOWER(TRIM(u.email)) = $1
          LIMIT 1`,
        [normalized],
      );
      if (!result.rows.length) return null;
      return mapDoctorRow(result.rows[0] as Record<string, unknown>);
    } catch (e1) {
      console.warn(
        "[doctorDirectoryLookupService] primary query failed, trying fallback:",
        e1,
      );
      const result = await postgresService.query(
        `SELECT u.id::text AS id,
                u.full_name,
                u.email,
                NULL::text AS city,
                NULL::text AS address,
                NULL::text AS postal_code
           FROM auth.users u
          WHERE LOWER(TRIM(COALESCE(u.role::text, ''))) = 'doctor'
            AND LOWER(TRIM(u.email)) = $1
          LIMIT 1`,
        [normalized],
      );
      if (!result.rows.length) return null;
      return mapDoctorRow(result.rows[0] as Record<string, unknown>);
    }
  },

  async searchByName(name: string, limit = 5): Promise<DoctorDirectoryMatch[]> {
    const term = name.trim();
    if (!term) return [];

    try {
      const result = await postgresService.query(
        `SELECT u.id::text AS id,
                u.full_name,
                u.email,
                dm.city,
                dm.address,
                dm.postal_code
           FROM auth.users u
           LEFT JOIN public.doctor_metadata dm ON dm.doctor_id = u.id
          WHERE LOWER(TRIM(COALESCE(u.role::text, ''))) = 'doctor'
            AND COALESCE(u.status::text, 'active') <> 'deleted'
            AND u.full_name ILIKE $1
          ORDER BY u.full_name ASC NULLS LAST
          LIMIT $2`,
        [`%${term}%`, limit],
      );
      return result.rows.map((row) =>
        mapDoctorRow(row as Record<string, unknown>)
      );
    } catch {
      return [];
    }
  },
};

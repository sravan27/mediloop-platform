import { postgresService } from "../../../shared/services/postgresService.ts";
import type {
  CreateSupplierApplicationInput,
  SupplierApplication,
  SupplierApplicationStatus,
} from "../types/supplierApplication.ts";

function rowToSupplierApplication(row: Record<string, unknown>): SupplierApplication {
  return {
    id: String(row.id),
    companyName: String(row.company_name),
    legalName: String(row.legal_name),
    contactName: String(row.contact_name),
    contactEmail: String(row.contact_email),
    contactPhone: String(row.contact_phone),
    businessRegistrationNumber: row.business_registration_number == null
      ? null
      : String(row.business_registration_number),
    vatNumber: row.vat_number == null ? null : String(row.vat_number),
    country: String(row.country),
    addressJson: row.address_json && typeof row.address_json === "object"
      ? (row.address_json as Record<string, unknown>)
      : null,
    productCategories: Array.isArray(row.product_categories)
      ? row.product_categories.map(String)
      : null,
    message: row.message == null ? null : String(row.message),
    status: String(row.status) as SupplierApplicationStatus,
    reviewedByUserId: row.reviewed_by_user_id == null
      ? null
      : String(row.reviewed_by_user_id),
    reviewedAt: row.reviewed_at == null ? null : String(row.reviewed_at),
    reviewNote: row.review_note == null ? null : String(row.review_note),
    createdSupplierTenantId: row.created_supplier_tenant_id == null
      ? null
      : String(row.created_supplier_tenant_id),
    pendingAdminInviteEmail: row.pending_admin_invite_email == null
      ? null
      : String(row.pending_admin_invite_email),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export class SupplierApplicationRepository {
  async create(input: CreateSupplierApplicationInput): Promise<SupplierApplication> {
    const { rows } = await postgresService.query(
      `INSERT INTO supplier_applications (
         company_name,
         legal_name,
         contact_name,
         contact_email,
         contact_phone,
         business_registration_number,
         vat_number,
         country,
         address_json,
         product_categories,
         message,
         status
       ) VALUES (
         $1, $2, $3, lower($4), $5, $6, $7, $8, $9::jsonb, $10::text[], $11, 'submitted'
       )
       RETURNING *`,
      [
        input.companyName,
        input.legalName,
        input.contactName,
        input.contactEmail,
        input.contactPhone,
        input.businessRegistrationNumber ?? null,
        input.vatNumber ?? null,
        input.country,
        input.addressJson ? JSON.stringify(input.addressJson) : null,
        input.productCategories ?? null,
        input.message ?? null,
      ],
    );
    return rowToSupplierApplication(rows[0] as Record<string, unknown>);
  }

  async findById(id: string): Promise<SupplierApplication | null> {
    const { rows } = await postgresService.query(
      `SELECT * FROM supplier_applications WHERE id = $1::uuid LIMIT 1`,
      [id],
    );
    if (!rows.length) return null;
    return rowToSupplierApplication(rows[0] as Record<string, unknown>);
  }

  async list(): Promise<SupplierApplication[]> {
    const { rows } = await postgresService.query(
      `SELECT * FROM supplier_applications ORDER BY created_at DESC`,
    );
    return rows.map((row) => rowToSupplierApplication(row as Record<string, unknown>));
  }

  async updateReview(
    id: string,
    status: SupplierApplicationStatus,
    reviewedByUserId: string,
    reviewNote: string | null,
  ): Promise<SupplierApplication | null> {
    const { rows } = await postgresService.query(
      `UPDATE supplier_applications
       SET
         status = $2,
         reviewed_by_user_id = $3::uuid,
         reviewed_at = now(),
         review_note = $4,
         updated_at = now()
       WHERE id = $1::uuid
       RETURNING *`,
      [id, status, reviewedByUserId, reviewNote],
    );
    if (!rows.length) return null;
    return rowToSupplierApplication(rows[0] as Record<string, unknown>);
  }

  /** Reserve tenant id before provisioning so retries are idempotent after partial failure. */
  async claimSupplierTenantId(
    id: string,
    tenantId: string,
  ): Promise<SupplierApplication | null> {
    const { rows } = await postgresService.query(
      `UPDATE supplier_applications
       SET created_supplier_tenant_id = $2::uuid, updated_at = now()
       WHERE id = $1::uuid AND created_supplier_tenant_id IS NULL
       RETURNING *`,
      [id, tenantId],
    );
    if (!rows.length) return null;
    return rowToSupplierApplication(rows[0] as Record<string, unknown>);
  }

  async markTenantCreated(
    id: string,
    tenantId: string,
    reviewedByUserId: string,
    pendingAdminInviteEmail: string | null,
  ): Promise<SupplierApplication | null> {
    const { rows } = await postgresService.query(
      `UPDATE supplier_applications
       SET
         status = 'tenant_created',
         created_supplier_tenant_id = $2::uuid,
         reviewed_by_user_id = $3::uuid,
         reviewed_at = now(),
         pending_admin_invite_email = $4,
         updated_at = now()
       WHERE id = $1::uuid
       RETURNING *`,
      [id, tenantId, reviewedByUserId, pendingAdminInviteEmail],
    );
    if (!rows.length) return null;
    return rowToSupplierApplication(rows[0] as Record<string, unknown>);
  }
}

export const supplierApplicationRepository = new SupplierApplicationRepository();

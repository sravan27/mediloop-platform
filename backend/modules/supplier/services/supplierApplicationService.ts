import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import {
  supplierApplicationRepository,
  type SupplierApplicationRepository,
} from "../repositories/supplierApplicationRepository.ts";
import type {
  CreateSupplierApplicationInput,
  SupplierApplication,
  SupplierApplicationStatus,
} from "../types/supplierApplication.ts";
import { postgresService } from "../../../shared/services/postgresService.ts";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const COUNTRY_RE = /^[A-Za-z][A-Za-z\s\-']{1,79}$/;

export interface SupplierTenantProvisioner {
  ensureSupplierTenant(input: {
    tenantId: string;
    tenantDisplayName: string;
    legalName: string;
    contactEmail: string;
  }): Promise<{ tenantId: string; pendingAdminInviteEmail: string | null }>;
}

/** Mirrors `backend/scripts/provision-supplier-tenant.ts` (idempotent steps). */
export class DefaultSupplierTenantProvisioner implements SupplierTenantProvisioner {
  async ensureSupplierTenant(input: {
    tenantId: string;
    tenantDisplayName: string;
    legalName: string;
    contactEmail: string;
  }): Promise<{ tenantId: string; pendingAdminInviteEmail: string | null }> {
    const user = await this.findUserByEmail(input.contactEmail);
    const domain = user?.id ?? `supplier-app:${input.tenantId}`;

    await this.ensureTenant(input.tenantId, input.tenantDisplayName, domain);
    await this.ensureSupplierProfile(
      input.tenantId,
      input.legalName,
      input.tenantDisplayName,
    );

    if (!user) {
      return { tenantId: input.tenantId, pendingAdminInviteEmail: input.contactEmail };
    }

    await this.ensureMembership(user.id, input.tenantId, "supplier_admin");
    await this.syncGlobalRole(user.id, "supplier_admin");
    return { tenantId: input.tenantId, pendingAdminInviteEmail: null };
  }

  private async findUserByEmail(
    email: string,
  ): Promise<{ id: string; role: string } | null> {
    const { rows } = await postgresService.query(
      `SELECT id::text AS id, role FROM auth.users WHERE lower(email) = lower($1) LIMIT 1`,
      [email],
    );
    if (!rows.length) return null;
    const row = rows[0] as { id: string; role: string };
    return { id: row.id, role: row.role };
  }

  private async ensureTenant(
    tenantId: string,
    displayName: string,
    domain: string,
  ): Promise<void> {
    const existing = await postgresService.query(
      `SELECT id, tenant_type FROM public.tenants WHERE id = $1::uuid`,
      [tenantId],
    );
    if (existing.rows.length) {
      const tt = (existing.rows[0] as { tenant_type?: string }).tenant_type;
      if ((tt ?? "").toLowerCase() !== "supplier") {
        throw new Error(
          `Tenant ${tenantId} exists but tenant_type is "${tt ?? "null"}", expected supplier`,
        );
      }
      return;
    }

    const schemaName = `tenant_${tenantId.replace(/-/g, "_")}`;
    await postgresService.query(
      `INSERT INTO public.tenants
         (id, name, schema, domain, is_active, created_at, updated_at, tenant_type)
       VALUES ($1::uuid, $2, $3, $4, true, NOW(), NOW(), 'supplier')`,
      [tenantId, displayName, schemaName, domain],
    );
    await postgresService.createTenantSchema(schemaName);
  }

  private async ensureSupplierProfile(
    tenantId: string,
    legalName: string,
    tradingName: string,
  ): Promise<void> {
    const { rows } = await postgresService.query(
      `SELECT tenant_id FROM supplier_tenants WHERE tenant_id = $1::uuid`,
      [tenantId],
    );
    if (rows.length) return;

    await postgresService.query(
      `INSERT INTO supplier_tenants (tenant_id, legal_name, trading_name, status)
       VALUES ($1::uuid, $2, $3, 'pending')`,
      [tenantId, legalName, tradingName],
    );
  }

  private async ensureMembership(
    userId: string,
    tenantId: string,
    role: string,
  ): Promise<void> {
    const { rows } = await postgresService.query(
      `SELECT id FROM public.user_tenants
       WHERE user_id = $1::uuid AND tenant_id = $2::uuid
       LIMIT 1`,
      [userId, tenantId],
    );
    if (rows.length) return;

    const hasPrimary = await postgresService.query(
      `SELECT 1 FROM public.user_tenants WHERE user_id = $1::uuid AND is_primary = true LIMIT 1`,
      [userId],
    );
    const isPrimary = hasPrimary.rows.length === 0;

    await postgresService.query(
      `INSERT INTO public.user_tenants
         (user_id, tenant_id, role, is_active, is_primary, status, accepted_at, created_at, updated_at)
       VALUES ($1::uuid, $2::uuid, $3, true, $4, 'active', NOW(), NOW(), NOW())`,
      [userId, tenantId, role, isPrimary],
    );
  }

  private async syncGlobalRole(userId: string, membershipRole: string): Promise<void> {
    await postgresService.query(
      `UPDATE auth.users SET role = $2, updated_at = NOW() WHERE id = $1::uuid`,
      [userId, membershipRole],
    );
  }
}

function normalizeText(
  value: unknown,
  field: string,
  required = false,
  maxLength = 250,
): string | null {
  if (value == null || value === "") {
    if (required) {
      throw PrescriptionServiceError.badRequest("field_required", `${field} is required`, {
        field,
      });
    }
    return null;
  }
  if (typeof value !== "string") {
    throw PrescriptionServiceError.badRequest("invalid_field", `${field} must be a string`, {
      field,
    });
  }
  const trimmed = value.trim();
  if (!trimmed && required) {
    throw PrescriptionServiceError.badRequest("field_required", `${field} is required`, {
      field,
    });
  }
  if (trimmed.length > maxLength) {
    throw PrescriptionServiceError.badRequest("field_too_long", `${field} exceeds maximum length`, {
      field,
      maxLength,
    });
  }
  return trimmed || null;
}

function parseCreateInput(raw: unknown): CreateSupplierApplicationInput {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw PrescriptionServiceError.badRequest("invalid_body", "Request body must be a JSON object");
  }
  const body = raw as Record<string, unknown>;
  const contactEmail = normalizeText(body.contactEmail, "contactEmail", true, 320)!.toLowerCase();
  if (!EMAIL_RE.test(contactEmail)) {
    throw PrescriptionServiceError.badRequest("invalid_email", "contactEmail is not valid");
  }
  const country = normalizeText(body.country, "country", true, 80)!;
  if (!COUNTRY_RE.test(country)) {
    throw PrescriptionServiceError.badRequest("invalid_country", "country is not valid");
  }
  const categories = Array.isArray(body.productCategories)
    ? body.productCategories.filter((v): v is string => typeof v === "string").map((v) => v.trim())
      .filter(Boolean)
    : null;
  const addressJson = (body.addressJson && typeof body.addressJson === "object" &&
      !Array.isArray(body.addressJson))
    ? body.addressJson as Record<string, unknown>
    : null;
  return {
    companyName: normalizeText(body.companyName, "companyName", true)!,
    legalName: normalizeText(body.legalName, "legalName", true)!,
    contactName: normalizeText(body.contactName, "contactName", true)!,
    contactEmail,
    contactPhone: normalizeText(body.contactPhone, "contactPhone", true)!,
    businessRegistrationNumber: normalizeText(
      body.businessRegistrationNumber,
      "businessRegistrationNumber",
    ),
    vatNumber: normalizeText(body.vatNumber, "vatNumber"),
    country,
    addressJson,
    productCategories: categories?.length ? categories : null,
    message: normalizeText(body.message, "message", false, 2000),
  };
}

export class SupplierApplicationService {
  constructor(
    private readonly repo: SupplierApplicationRepository = supplierApplicationRepository,
    private readonly provisioner: SupplierTenantProvisioner = new DefaultSupplierTenantProvisioner(),
  ) {}

  async submit(raw: unknown): Promise<SupplierApplication> {
    const input = parseCreateInput(raw);
    try {
      return await this.repo.create(input);
    } catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
      if (msg.includes("uq_supplier_applications_company_email_open")) {
        throw PrescriptionServiceError.conflict(
          "duplicate_supplier_application",
          "An active supplier application already exists for this company/email",
        );
      }
      throw err;
    }
  }

  list(): Promise<SupplierApplication[]> {
    return this.repo.list();
  }

  async getOrThrow(id: string): Promise<SupplierApplication> {
    const row = await this.repo.findById(id);
    if (!row) {
      throw PrescriptionServiceError.notFound(
        "supplier_application_not_found",
        "Supplier application not found",
      );
    }
    return row;
  }

  async transitionReview(
    id: string,
    status: SupplierApplicationStatus,
    reviewedByUserId: string,
    reviewNote: string | null,
  ): Promise<SupplierApplication> {
    const updated = await this.repo.updateReview(id, status, reviewedByUserId, reviewNote);
    if (!updated) {
      throw PrescriptionServiceError.notFound(
        "supplier_application_not_found",
        "Supplier application not found",
      );
    }
    return updated;
  }

  async createTenant(
    id: string,
    reviewedByUserId: string,
  ): Promise<SupplierApplication> {
    let row = await this.getOrThrow(id);
    if (row.status === "tenant_created" && row.createdSupplierTenantId) {
      return row;
    }
    if (row.status !== "approved") {
      throw PrescriptionServiceError.badRequest(
        "supplier_application_not_approved",
        "Supplier tenant can only be created after approval",
      );
    }

    let tenantId = row.createdSupplierTenantId;
    if (!tenantId) {
      tenantId = crypto.randomUUID();
      const claimed = await this.repo.claimSupplierTenantId(id, tenantId);
      if (!claimed?.createdSupplierTenantId) {
        row = await this.getOrThrow(id);
        tenantId = row.createdSupplierTenantId;
      } else {
        tenantId = claimed.createdSupplierTenantId;
      }
    }
    if (!tenantId) {
      throw new Error("Failed to reserve supplier tenant id");
    }

    const provisioned = await this.provisioner.ensureSupplierTenant({
      tenantId,
      tenantDisplayName: row.companyName,
      legalName: row.legalName,
      contactEmail: row.contactEmail,
    });

    if (row.status !== "tenant_created") {
      const updated = await this.repo.markTenantCreated(
        id,
        provisioned.tenantId,
        reviewedByUserId,
        provisioned.pendingAdminInviteEmail,
      );
      if (!updated) {
        throw PrescriptionServiceError.notFound(
          "supplier_application_not_found",
          "Supplier application not found",
        );
      }
      return updated;
    }

    return await this.getOrThrow(id);
  }
}

export const supplierApplicationService = new SupplierApplicationService();

import { PrescriptionServiceError } from "../../prescriptions/services/errors.ts";
import {
  PartnerApplicationRepository,
  partnerApplicationRepository,
} from "../repositories/partnerApplicationRepository.ts";
import type {
  CreatePartnerApplicationInput,
  PartnerApplicationCreated,
  PartnerBusinessType,
  PartnershipInterest,
} from "../types/partnerApplication.ts";
import {
  PARTNER_BUSINESS_TYPES,
  PARTNERSHIP_INTERESTS,
} from "../types/partnerApplication.ts";

const MAX_SHORT = 200;
const MAX_MEDIUM = 500;
const MAX_LONG = 4000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function stripControlChars(value: string): string {
  return value.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "");
}

function sanitizeText(
  value: unknown,
  field: string,
  { required = false, max = MAX_SHORT }: { required?: boolean; max?: number } = {},
): string | null {
  if (value == null || value === "") {
    if (required) {
      throw PrescriptionServiceError.badRequest(
        "field_required",
        `${field} is required`,
        { field },
      );
    }
    return null;
  }
  if (typeof value !== "string") {
    throw PrescriptionServiceError.badRequest(
      "invalid_field",
      `${field} must be a string`,
      { field },
    );
  }
  const trimmed = stripControlChars(value).trim();
  if (!trimmed && required) {
    throw PrescriptionServiceError.badRequest(
      "field_required",
      `${field} is required`,
      { field },
    );
  }
  if (trimmed.length > max) {
    throw PrescriptionServiceError.badRequest(
      "field_too_long",
      `${field} exceeds maximum length`,
      { field, max },
    );
  }
  return trimmed || null;
}

function parseBooleanOptional(
  value: unknown,
  field: string,
): boolean | null {
  if (value == null || value === "") return null;
  if (typeof value === "boolean") return value;
  if (value === "yes" || value === "true") return true;
  if (value === "no" || value === "false") return false;
  throw PrescriptionServiceError.badRequest(
    "invalid_field",
    `${field} must be a boolean`,
    { field },
  );
}

function requireTrue(value: unknown, field: string, message: string): void {
  if (value !== true) {
    throw PrescriptionServiceError.badRequest(
      "acknowledgement_required",
      message,
      { field },
    );
  }
}

export class PartnerApplicationService {
  constructor(
    private readonly repo: PartnerApplicationRepository = partnerApplicationRepository,
  ) {}

  async submit(
    raw: unknown,
  ): Promise<PartnerApplicationCreated> {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_body",
        "Request body must be a JSON object",
      );
    }
    const body = raw as Record<string, unknown>;

    const companyName = sanitizeText(body.companyName, "companyName", {
      required: true,
      max: MAX_SHORT,
    })!;
    const businessTypeRaw = sanitizeText(body.businessType, "businessType", {
      required: true,
      max: MAX_SHORT,
    })!;
    const country = sanitizeText(body.country, "country", {
      required: true,
      max: MAX_SHORT,
    })!;
    const website = sanitizeText(body.website, "website", { max: MAX_MEDIUM });
    const companySize = sanitizeText(body.companySize, "companySize", {
      max: MAX_SHORT,
    });
    const firstName = sanitizeText(body.firstName, "firstName", {
      required: true,
      max: MAX_SHORT,
    })!;
    const lastName = sanitizeText(body.lastName, "lastName", {
      required: true,
      max: MAX_SHORT,
    })!;
    const businessEmailRaw = sanitizeText(body.businessEmail, "businessEmail", {
      required: true,
      max: MAX_MEDIUM,
    })!;
    const businessEmail = businessEmailRaw!.toLowerCase();
    if (!EMAIL_RE.test(businessEmail)) {
      throw PrescriptionServiceError.badRequest(
        "invalid_email",
        "businessEmail is not valid",
        { field: "businessEmail" },
      );
    }
    const phoneNumber = sanitizeText(body.phoneNumber, "phoneNumber", {
      max: MAX_SHORT,
    });
    const jobTitle = sanitizeText(body.jobTitle, "jobTitle", { max: MAX_SHORT });
    const productsServicesDescription = sanitizeText(
      body.productsServicesDescription,
      "productsServicesDescription",
      { required: true, max: MAX_LONG },
    )!;
    const countriesServed = sanitizeText(
      body.countriesServed,
      "countriesServed",
      { max: MAX_MEDIUM },
    );
    const expectedMonthlyOrderVolume = sanitizeText(
      body.expectedMonthlyOrderVolume,
      "expectedMonthlyOrderVolume",
      { max: MAX_SHORT },
    );

    if (
      !PARTNER_BUSINESS_TYPES.includes(businessTypeRaw as PartnerBusinessType)
    ) {
      throw PrescriptionServiceError.badRequest(
        "invalid_business_type",
        "businessType is not supported",
        { allowed: [...PARTNER_BUSINESS_TYPES] },
      );
    }
    const businessType = businessTypeRaw as PartnerBusinessType;

    if (!Array.isArray(body.partnershipInterests)) {
      throw PrescriptionServiceError.badRequest(
        "field_required",
        "partnershipInterests must be a non-empty array",
        { field: "partnershipInterests" },
      );
    }
    const partnershipInterests: PartnershipInterest[] = [];
    const seen = new Set<string>();
    for (const item of body.partnershipInterests) {
      if (typeof item !== "string") continue;
      const key = item.trim();
      if (!key || seen.has(key)) continue;
      if (!PARTNERSHIP_INTERESTS.includes(key as PartnershipInterest)) {
        throw PrescriptionServiceError.badRequest(
          "invalid_partnership_interest",
          `Unknown partnership interest: ${key}`,
          { field: "partnershipInterests" },
        );
      }
      seen.add(key);
      partnershipInterests.push(key as PartnershipInterest);
    }
    if (partnershipInterests.length === 0) {
      throw PrescriptionServiceError.badRequest(
        "field_required",
        "Select at least one partnership interest",
        { field: "partnershipInterests" },
      );
    }

    requireTrue(
      body.complianceAccuracyConfirmed,
      "complianceAccuracyConfirmed",
      "Compliance acknowledgement is required",
    );
    requireTrue(
      body.contactConsentConfirmed,
      "contactConsentConfirmed",
      "Contact consent is required",
    );

    const input: CreatePartnerApplicationInput = {
      companyName,
      businessType,
      country,
      website,
      companySize,
      firstName,
      lastName,
      businessEmail,
      phoneNumber,
      jobTitle,
      partnershipInterests,
      productsServicesDescription,
      suppliesPharmacies: parseBooleanOptional(
        body.suppliesPharmacies,
        "suppliesPharmacies",
      ),
      countriesServed,
      expectedMonthlyOrderVolume,
      apiAccessRequired: parseBooleanOptional(
        body.apiAccessRequired,
        "apiAccessRequired",
      ),
      complianceAccuracyConfirmed: true,
      contactConsentConfirmed: true,
    };

    const created = await this.repo.create({
      ...input,
      businessType,
      partnershipInterests,
    });

    return {
      id: created.id,
      status: created.status,
      createdAt: created.createdAt,
    };
  }
}

export const partnerApplicationService = new PartnerApplicationService();

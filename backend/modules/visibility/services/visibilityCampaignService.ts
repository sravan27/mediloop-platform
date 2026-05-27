import { visibilityCampaignRepository } from "../repositories/visibilityCampaignRepository.ts";
import type {
  CreateVisibilityCampaignInput,
  UpdateVisibilityCampaignInput,
  VisibilityCampaign,
} from "../types/visibilityCampaign.ts";
import { VisibilityServiceError } from "./errors.ts";

const DOCTOR_AGGRESSIVE_TEMPLATE_PREFIXES = [
  "doctor_paid_rank",
  "doctor_sponsored_clinical",
  "doctor_pay_to_rank",
];

export class VisibilityCampaignService {
  constructor(
    private readonly repo = visibilityCampaignRepository,
  ) {}

  async list(): Promise<VisibilityCampaign[]> {
    return this.repo.list({ limit: 200 });
  }

  async getOrThrow(id: string): Promise<VisibilityCampaign> {
    const row = await this.repo.getById(id);
    if (!row) throw VisibilityServiceError.notFound("campaign_not_found", "Campaign not found");
    return row;
  }

  async create(input: CreateVisibilityCampaignInput): Promise<VisibilityCampaign> {
    this.validateDates(input.startAt, input.endAt);
    this.rejectDoctorAggressiveTemplate(input.metadata);
    if (input.boostWeight != null && input.boostWeight > 1.15) {
      throw VisibilityServiceError.badRequest(
        "boost_weight_too_high",
        "boost_weight cannot exceed 1.15 in this release",
      );
    }
    return this.repo.create(input);
  }

  async update(id: string, input: UpdateVisibilityCampaignInput): Promise<VisibilityCampaign> {
    const existing = await this.getOrThrow(id);
    if (input.startAt || input.endAt) {
      this.validateDates(
        input.startAt ?? existing.startAt,
        input.endAt ?? existing.endAt,
      );
    }
    if (input.metadata) this.rejectDoctorAggressiveTemplate(input.metadata);
    if (input.boostWeight != null && input.boostWeight > 1.15) {
      throw VisibilityServiceError.badRequest(
        "boost_weight_too_high",
        "boost_weight cannot exceed 1.15 in this release",
      );
    }
    const updated = await this.repo.update(id, input);
    if (!updated) {
      throw VisibilityServiceError.notFound("campaign_not_found", "Campaign not found");
    }
    return updated;
  }

  async activate(id: string): Promise<VisibilityCampaign> {
    const row = await this.getOrThrow(id);
    if (row.status === "rejected") {
      throw VisibilityServiceError.badRequest(
        "campaign_rejected",
        "Cannot activate a rejected campaign",
      );
    }
    const updated = await this.repo.setStatus(id, "active");
    return updated!;
  }

  async pause(id: string): Promise<VisibilityCampaign> {
    await this.getOrThrow(id);
    const updated = await this.repo.setStatus(id, "paused");
    return updated!;
  }

  private validateDates(startAt: string, endAt: string): void {
    if (new Date(endAt).getTime() <= new Date(startAt).getTime()) {
      throw VisibilityServiceError.badRequest(
        "invalid_date_range",
        "end_at must be after start_at",
      );
    }
  }

  private rejectDoctorAggressiveTemplate(metadata?: Record<string, unknown>): void {
    const key = String(metadata?.template_key ?? "").toLowerCase();
    if (!key) return;
    for (const banned of DOCTOR_AGGRESSIVE_TEMPLATE_PREFIXES) {
      if (key.includes(banned)) {
        throw VisibilityServiceError.badRequest(
          "doctor_paid_boost_forbidden",
          "Aggressive doctor paid ranking templates are not allowed",
        );
      }
    }
  }
}

export const visibilityCampaignService = new VisibilityCampaignService();

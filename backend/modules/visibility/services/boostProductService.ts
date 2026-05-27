import { boostProductRepository } from "../repositories/boostProductRepository.ts";
import type { BoostProduct, UpdateBoostProductInput } from "../types/boostProduct.ts";
import { visibilityTemplateKeyForBoostProduct } from "./boostProductCampaignMapping.ts";
import { VisibilityServiceError } from "./errors.ts";

const MAX_BOOST_WEIGHT = 1.15;

export class BoostProductService {
  constructor(private readonly repo = boostProductRepository) {}

  async listPublic(filters?: {
    ownerType?: string;
    targetEntityType?: string;
  }): Promise<BoostProduct[]> {
    return this.repo.list({
      ...filters,
      activeOnly: true,
    });
  }

  async listAdmin(): Promise<BoostProduct[]> {
    return this.repo.listAllAdmin();
  }

  async getOrThrow(id: string): Promise<BoostProduct> {
    const row = await this.repo.getById(id);
    if (!row) {
      throw VisibilityServiceError.notFound("boost_product_not_found", "Boost product not found");
    }
    return row;
  }

  async update(id: string, input: UpdateBoostProductInput): Promise<BoostProduct> {
    if (input.boostWeight != null && input.boostWeight > MAX_BOOST_WEIGHT) {
      throw VisibilityServiceError.badRequest(
        "boost_weight_too_high",
        `boost_weight cannot exceed ${MAX_BOOST_WEIGHT}`,
      );
    }
    const row = await this.repo.getById(id);
    if (!row) {
      throw VisibilityServiceError.notFound("boost_product_not_found", "Boost product not found");
    }
    const templateKey = visibilityTemplateKeyForBoostProduct(row.key);
    if (templateKey && templateKey !== row.visibilityTemplateKey) {
      throw VisibilityServiceError.badRequest(
        "template_mapping_mismatch",
        "Boost product has invalid visibility template mapping",
      );
    }
    const updated = await this.repo.update(id, input);
    if (!updated) {
      throw VisibilityServiceError.notFound("boost_product_not_found", "Boost product not found");
    }
    return updated;
  }
}

export const boostProductService = new BoostProductService();

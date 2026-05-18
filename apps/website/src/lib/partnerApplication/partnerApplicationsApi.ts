import { mediloopFetchJson } from "../../modules/ecommerce/lib/mediloopApi.ts";
import type { PartnerApplicationFormState } from "./constants.ts";
import { formStateToApiPayload } from "./constants.ts";

export interface PartnerApplicationCreatedResponse {
  id: string;
  status: "pending" | "reviewing" | "approved" | "rejected";
  createdAt: string;
}

export async function submitPartnerApplication(
  form: PartnerApplicationFormState,
): Promise<PartnerApplicationCreatedResponse> {
  return mediloopFetchJson<PartnerApplicationCreatedResponse>(
    "/api/partner-applications",
    {
      method: "POST",
      body: JSON.stringify(formStateToApiPayload(form)),
    },
  );
}

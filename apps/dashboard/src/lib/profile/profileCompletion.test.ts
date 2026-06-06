import { describe, expect, it } from "vitest";
import { computeProfileCompletion } from "./profileCompletion";

describe("computeProfileCompletion", () => {
  it("returns 0% when patient profile is empty", () => {
    const result = computeProfileCompletion({
      role: "patient",
      profile: null,
      addresses: [],
      nextOfKinContacts: [],
      hasDefaultPharmacy: false,
      hasDoctorConnection: false,
      hasPaymentMethod: false,
    });
    expect(result.filledCount).toBe(0);
    expect(result.totalCount).toBe(18);
    expect(result.percent).toBe(0);
  });

  it("counts filled fields across patient profile tabs", () => {
    const result = computeProfileCompletion({
      role: "patient",
      profile: {
        id: "u1",
        role: "patient",
        avatar_url: "https://example.com/a.jpg",
        date_of_birth: "1990-01-01",
        cns_number: "1234567890123",
        cns_card_front: "front.jpg",
      } as never,
      addresses: [
        {
          id: "a1",
          user_id: "u1",
          street: "1 Main St",
          city: "Luxembourg",
          postal_code: "1234",
          country: "LU",
          type: "main",
          is_default: true,
        },
      ],
      nextOfKinContacts: [
        {
          id: "n1",
          user_id: "u1",
          full_name: "Jane Doe",
          phone_number: "+352123456",
          relation: "spouse",
          street: "2 Side St",
          city: "Luxembourg",
          postal_code: "1234",
          country: "LU",
          created_at: "",
          updated_at: "",
        },
      ],
      hasDefaultPharmacy: true,
      hasDoctorConnection: true,
      hasPaymentMethod: true,
    });

    expect(result.filledCount).toBe(18);
    expect(result.percent).toBe(100);
  });
});

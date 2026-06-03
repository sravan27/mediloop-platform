import { describe, expect, it } from "vitest";
import {
  checkoutUrlFromNotificationMeta,
  isOrderPaymentNotification,
  mapApiRowToNotification,
  mergeNotificationHistoryById,
  orderIdFromNotificationMeta,
  resolveMarkInboxForNotification,
  teleconsultationIdFromNotificationMeta,
} from "./notificationInbox";
import type { Notification } from "@/types/notifications";
import type { ApiNotificationRow } from "@/services/notificationsApi";

describe("mapApiRowToNotification", () => {
  it("copies scope_type from row into meta", () => {
    const row: ApiNotificationRow = {
      id: "n1",
      title: "T",
      body: "B",
      sent_at: "2026-01-01T00:00:00Z",
      scope_type: "professional_personal",
      data: { type: "patient_connection_request" },
    };
    const n = mapApiRowToNotification(row, "user-1");
    expect(n.meta?.scope_type).toBe("professional_personal");
    expect(n.type).toBe("patient_connection_request");
  });

  it("prefers row.scope_type over data.scope_type", () => {
    const row: ApiNotificationRow = {
      id: "n2",
      title: "T",
      body: "B",
      scope_type: "tenant",
      data: { scope_type: "professional_personal", type: "x" },
    };
    const n = mapApiRowToNotification(row, "u");
    expect(n.meta?.scope_type).toBe("tenant");
  });

  it("parses stringified JSON data and reads teleconsultation_id", () => {
    const row: ApiNotificationRow = {
      id: "n3",
      title: "Req",
      body: "Body",
      sent_at: "2026-01-02T00:00:00Z",
      scope_type: "professional_personal",
      data: JSON.stringify({
        type: "consultation_request_pending",
        teleconsultation_id: "tc-uuid-1",
        scope_type: "professional_personal",
      }),
    };
    const n = mapApiRowToNotification(row, "u");
    expect(n.type).toBe("consultation_request_pending");
    expect(teleconsultationIdFromNotificationMeta(n.meta)).toBe("tc-uuid-1");
  });

  it("falls back notification type to row.event_type when data.type missing", () => {
    const row: ApiNotificationRow = {
      id: "n4",
      title: "T",
      body: "B",
      sent_at: "2026-01-03T00:00:00Z",
      scope_type: "professional_personal",
      event_type: "consultation_request_pending",
      data: { teleconsultation_id: "tc-2" },
    };
    const n = mapApiRowToNotification(row, "u");
    expect(n.type).toBe("consultation_request_pending");
    expect(teleconsultationIdFromNotificationMeta(n.meta)).toBe("tc-2");
  });
});

describe("teleconsultationIdFromNotificationMeta", () => {
  it("accepts camelCase key", () => {
    expect(
      teleconsultationIdFromNotificationMeta({
        teleconsultationId: "abc",
      }),
    ).toBe("abc");
  });
});

describe("order payment notification helpers", () => {
  it("detects payment notifications by kind and event type", () => {
    expect(
      isOrderPaymentNotification("order_payment", {
        kind: "order.payment_request",
        orderId: "order-1",
      }),
    ).toBe(true);
    expect(
      isOrderPaymentNotification("order.payment_requested", {
        orderId: "order-1",
      }),
    ).toBe(true);
    expect(
      isOrderPaymentNotification("prescription.signed", {
        prescriptionId: "rx-1",
      }),
    ).toBe(false);
    expect(
      isOrderPaymentNotification("prescription.signed", {
        kind: "order.payment_request",
        orderId: "order-1",
      }),
    ).toBe(true);
  });

  it("reads orderId and checkoutUrl from meta", () => {
    expect(
      orderIdFromNotificationMeta({ order_id: "ord-99" }),
    ).toBe("ord-99");
    expect(
      checkoutUrlFromNotificationMeta({
        checkout_url: "https://checkout.stripe.test/cs_test",
      }),
    ).toBe("https://checkout.stripe.test/cs_test");
  });
});

describe("resolveMarkInboxForNotification", () => {
  it("returns professional_personal when meta says so", () => {
    const n: Notification = {
      id: "1",
      user_id: "u",
      type: "t",
      title: "",
      message: "",
      read: false,
      created_at: "",
      meta: { scope_type: "professional_personal" },
    };
    expect(
      resolveMarkInboxForNotification(n, undefined),
    ).toBe("professional_personal");
    expect(
      resolveMarkInboxForNotification(n, "tenant"),
    ).toBe("professional_personal");
  });

  it("falls back to default inbox", () => {
    expect(resolveMarkInboxForNotification(undefined, "tenant")).toBe("tenant");
  });

  it("returns personal_health when meta says so", () => {
    const n: Notification = {
      id: "1",
      user_id: "u",
      type: "consultation_booked_by_doctor",
      title: "",
      message: "",
      read: false,
      created_at: "",
      meta: { scope_type: "personal_health" },
    };
    expect(resolveMarkInboxForNotification(n, undefined)).toBe("personal_health");
  });
});

describe("mergeNotificationHistoryById", () => {
  it("dedupes by id and sorts by sent_at desc", () => {
    const a: ApiNotificationRow = {
      id: "same",
      title: "old",
      body: "",
      sent_at: "2026-01-01T00:00:00Z",
    };
    const b: ApiNotificationRow = {
      id: "same",
      title: "newer",
      body: "",
      sent_at: "2026-06-01T00:00:00Z",
    };
    const c: ApiNotificationRow = {
      id: "other",
      title: "x",
      body: "",
      sent_at: "2026-03-01T00:00:00Z",
    };
    const merged = mergeNotificationHistoryById([a, c], [b]);
    expect(merged.map((r) => r.id)).toEqual(["same", "other"]);
    expect(merged.find((r) => r.id === "same")?.title).toBe("newer");
  });
});

import type { DeliveryRoutingProvider } from "./deliveryRoutingProvider.ts";
import { mockDeliveryRoutingProvider } from "./mockDeliveryRoutingProvider.ts";
import { OsrmDeliveryRoutingProvider } from "./osrmDeliveryRoutingProvider.ts";

export function resolveDeliveryRoutingProviderName(): "mock" | "osrm" {
  const configured = (Deno.env.get("DELIVERY_ROUTING_PROVIDER") ?? "mock")
    .toLowerCase();
  if (configured === "osrm") return "osrm";
  return "mock";
}

export function createDeliveryRoutingProvider(): DeliveryRoutingProvider {
  const name = resolveDeliveryRoutingProviderName();
  if (name === "osrm") {
    const base = Deno.env.get("OSRM_BASE_URL")?.trim();
    if (!base) {
      console.warn(
        "[deliveryRouting] DELIVERY_ROUTING_PROVIDER=osrm but OSRM_BASE_URL unset — using mock",
      );
      return mockDeliveryRoutingProvider;
    }
    return new OsrmDeliveryRoutingProvider(base);
  }
  return mockDeliveryRoutingProvider;
}

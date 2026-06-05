import { NextResponse } from "next/server";
import { marketplaceBackendFetch } from "@/lib/marketplaceApiProxy";

export async function POST() {
  const res = await marketplaceBackendFetch("/api/marketplace/payment-methods/setup-intent", {
    method: "POST",
  });
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}

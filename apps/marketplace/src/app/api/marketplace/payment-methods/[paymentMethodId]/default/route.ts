import { NextResponse } from "next/server";
import { marketplaceBackendFetch } from "@/lib/marketplaceApiProxy";

type Params = { params: Promise<{ paymentMethodId: string }> };

export async function POST(_request: Request, { params }: Params) {
  const { paymentMethodId } = await params;
  const res = await marketplaceBackendFetch(
    `/api/marketplace/payment-methods/${encodeURIComponent(paymentMethodId)}/default`,
    { method: "POST" },
  );
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}

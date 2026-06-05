import { NextResponse } from "next/server";
import { marketplaceBackendFetch } from "@/lib/marketplaceApiProxy";

type Params = { params: Promise<{ paymentMethodId: string }> };

export async function DELETE(_request: Request, { params }: Params) {
  const { paymentMethodId } = await params;
  const res = await marketplaceBackendFetch(
    `/api/marketplace/payment-methods/${encodeURIComponent(paymentMethodId)}`,
    { method: "DELETE" },
  );
  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}

import { MarketplaceOrderSuccessView } from "@/components/MarketplaceOrderSuccessView";

type PageProps = { params: Promise<{ orderId: string }> };

export default async function MarketplaceOrderSuccessPage({ params }: PageProps) {
  const { orderId } = await params;
  return <MarketplaceOrderSuccessView orderId={orderId} />;
}

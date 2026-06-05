import { notFound } from "next/navigation";
import { MarketplaceUiCaptureHarness } from "@/components/MarketplaceUiCaptureHarness";
import { MarketplaceUiCaptureBeforeHarness } from "@/components/MarketplaceUiCaptureBeforeHarness";

type Props = {
  searchParams: Promise<{ variant?: string }>;
};

export default async function MarketplaceUiCapturePage({ searchParams }: Props) {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  const params = await searchParams;
  const isBefore = params.variant === "before";

  return isBefore ? <MarketplaceUiCaptureBeforeHarness /> : <MarketplaceUiCaptureHarness />;
}

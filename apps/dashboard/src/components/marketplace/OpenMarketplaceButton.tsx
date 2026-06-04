import React, { useState } from "react";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { getAccessToken, MEDILOOP_API_BASE } from "@/lib/activeContext";
import {
  getMarketplaceCallbackUrl,
  getMarketplaceSsoCompleteUrl,
} from "@/lib/publicAppUrls";
import { openMarketplaceSso } from "@/services/marketplaceSsoApi";

type Props = {
  returnTo?: string;
  className?: string;
};

export function OpenMarketplaceButton({
  returnTo = "/products",
  className,
}: Props) {
  const [loading, setLoading] = useState(false);

  const handleClick = async () => {
    setLoading(true);
    try {
      await openMarketplaceSso({
        returnTo,
        apiBase: MEDILOOP_API_BASE,
        getAccessToken,
        redirectUri: getMarketplaceCallbackUrl(),
        ssoCompleteUrl: getMarketplaceSsoCompleteUrl(),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not open marketplace";
      toast.error(message);
      setLoading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={() => void handleClick()}
      disabled={loading}
      className={
        className ??
        "inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
      }
      data-testid="open-marketplace-button"
    >
      <ExternalLink className="h-4 w-4" aria-hidden />
      {loading ? "Opening…" : "Open Marketplace"}
    </button>
  );
}

export default OpenMarketplaceButton;
